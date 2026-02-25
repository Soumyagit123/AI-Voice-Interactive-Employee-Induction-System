/**
 * Economy Voice Service
 * Uses regular OpenAI APIs (Whisper + TTS + GPT-4o-mini) instead of expensive Realtime API
 *
 * Cost comparison:
 * - Realtime API: ~$4-5 per session
 * - This approach: ~$0.20-0.50 per session (10x cheaper!)
 *
 * APIs used:
 * - Whisper: Speech-to-Text ($0.006/min)
 * - TTS: Text-to-Speech ($0.015/1K chars)
 * - GPT-4o-mini: AI responses ($0.15/$0.60 per 1M tokens)
 */

import OpenAI from 'openai';
import { WebSocket } from 'ws';
import { Readable } from 'stream';

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Session state
interface EconomyVoiceSession {
  sessionId: string;
  clientWs: WebSocket;
  conversationHistory: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  isProcessing: boolean;
  audioChunks: Buffer[];
  lastActivityTime: number;
}

// System prompt for the voice assistant
const SYSTEM_PROMPT = `You are a helpful HR assistant. You help employees with questions about:
- Company policies
- Leave and time-off
- Benefits and compensation
- Workplace guidelines
- General HR inquiries

Keep your responses concise and conversational (2-3 sentences max) since this is a voice conversation.
Be friendly, professional, and helpful.`;

class EconomyVoiceService {
  private sessions: Map<string, EconomyVoiceSession> = new Map();

  /**
   * Create a new voice session
   */
  createSession(sessionId: string, clientWs: WebSocket): EconomyVoiceSession {
    const session: EconomyVoiceSession = {
      sessionId,
      clientWs,
      conversationHistory: [{ role: 'system', content: SYSTEM_PROMPT }],
      isProcessing: false,
      audioChunks: [],
      lastActivityTime: Date.now(),
    };

    this.sessions.set(sessionId, session);
    console.log(`📞 Economy voice session created: ${sessionId}`);

    return session;
  }

  /**
   * Get session by ID
   */
  getSession(sessionId: string): EconomyVoiceSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Close and cleanup session
   */
  closeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      this.sessions.delete(sessionId);
      console.log(`📞 Economy voice session closed: ${sessionId}`);
    }
  }

  /**
   * Process incoming audio chunk
   * Accumulates audio data until silence is detected or manual trigger
   */
  addAudioChunk(sessionId: string, audioData: Buffer): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    session.audioChunks.push(audioData);
    session.lastActivityTime = Date.now();
  }

  /**
   * Process accumulated audio - transcribe and respond
   * Called when user stops speaking (silence detected on frontend)
   */
  async processAudio(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session || session.isProcessing) return;

    if (session.audioChunks.length === 0) {
      console.log(`⚠️ No audio to process for session ${sessionId}`);
      return;
    }

    session.isProcessing = true;
    this.notifyClient(session, { type: 'processing_started' });

    try {
      // 1. Combine audio chunks
      const audioBuffer = Buffer.concat(session.audioChunks);
      session.audioChunks = []; // Clear for next recording

      // 2. Transcribe with Whisper
      console.log(`🎤 Transcribing audio (${audioBuffer.length} bytes)...`);
      const transcript = await this.transcribeAudio(audioBuffer);

      if (!transcript || transcript.trim().length === 0) {
        console.log(`⚠️ Empty transcript, ignoring`);
        session.isProcessing = false;
        this.notifyClient(session, { type: 'processing_ended' });
        return;
      }

      console.log(`📝 User said: "${transcript}"`);
      this.notifyClient(session, {
        type: 'user_transcript',
        transcript
      });

      // 3. Add to conversation history
      session.conversationHistory.push({ role: 'user', content: transcript });

      // 4. Get AI response
      console.log(`🤖 Getting AI response...`);
      const response = await this.getAIResponse(session);

      console.log(`💬 Assistant: "${response.substring(0, 100)}..."`);
      this.notifyClient(session, {
        type: 'assistant_response',
        text: response
      });

      // 5. Add to conversation history
      session.conversationHistory.push({ role: 'assistant', content: response });

      // 6. Convert to speech and stream
      console.log(`🔊 Converting to speech...`);
      await this.textToSpeechStream(session, response);

      session.isProcessing = false;
      this.notifyClient(session, { type: 'processing_ended' });

    } catch (error: any) {
      console.error(`❌ Error processing audio:`, error);
      session.isProcessing = false;
      this.notifyClient(session, {
        type: 'error',
        message: error.message || 'Failed to process audio'
      });
    }
  }

  /**
   * Process text input (fallback when voice doesn't work)
   */
  async processText(sessionId: string, text: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session || session.isProcessing) return;

    session.isProcessing = true;
    this.notifyClient(session, { type: 'processing_started' });

    try {
      console.log(`📝 User typed: "${text}"`);
      this.notifyClient(session, {
        type: 'user_transcript',
        transcript: text
      });

      // Add to conversation history
      session.conversationHistory.push({ role: 'user', content: text });

      // Get AI response
      console.log(`🤖 Getting AI response...`);
      const response = await this.getAIResponse(session);

      console.log(`💬 Assistant: "${response.substring(0, 100)}..."`);
      this.notifyClient(session, {
        type: 'assistant_response',
        text: response
      });

      // Add to conversation history
      session.conversationHistory.push({ role: 'assistant', content: response });

      // Convert to speech and stream
      console.log(`🔊 Converting to speech...`);
      await this.textToSpeechStream(session, response);

      session.isProcessing = false;
      this.notifyClient(session, { type: 'processing_ended' });

    } catch (error: any) {
      console.error(`❌ Error processing text:`, error);
      session.isProcessing = false;
      this.notifyClient(session, {
        type: 'error',
        message: error.message || 'Failed to process text'
      });
    }
  }

  /**
   * Transcribe audio using Whisper API
   */
  private async transcribeAudio(audioBuffer: Buffer): Promise<string> {
    // Use OpenAI's toFile utility for Node.js compatibility
    const { toFile } = await import('openai/uploads');
    const audioFile = await toFile(audioBuffer, 'audio.webm', { type: 'audio/webm' });

    const response = await openai.audio.transcriptions.create({
      file: audioFile,
      model: 'whisper-1',
      language: 'en',
    });

    return response.text;
  }

  /**
   * Get AI response using GPT-4o-mini
   */
  private async getAIResponse(session: EconomyVoiceSession): Promise<string> {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: session.conversationHistory as any,
      max_tokens: 300,
      temperature: 0.7,
    });

    return response.choices[0]?.message?.content || 'I apologize, I could not generate a response.';
  }

  /**
   * Convert text to speech and stream to client
   */
  private async textToSpeechStream(session: EconomyVoiceSession, text: string): Promise<void> {
    try {
      const response = await openai.audio.speech.create({
        model: 'tts-1',
        voice: 'nova', // Female voice, good for HR assistant
        input: text,
        response_format: 'mp3',
      });

      // Get the audio as ArrayBuffer
      const audioBuffer = await response.arrayBuffer();
      const audioBase64 = Buffer.from(audioBuffer).toString('base64');

      // Send complete audio to client
      this.notifyClient(session, {
        type: 'audio_response',
        audio: audioBase64,
        format: 'mp3',
      });

      console.log(`✅ Audio response sent (${audioBuffer.byteLength} bytes)`);

    } catch (error: any) {
      console.error(`❌ TTS error:`, error);
      throw new Error('Failed to generate speech');
    }
  }

  /**
   * Send greeting message when session starts
   */
  async sendGreeting(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    const greeting = "Hello! I'm your HR assistant. How can I help you today?";

    // Add to history
    session.conversationHistory.push({ role: 'assistant', content: greeting });

    // Send text
    this.notifyClient(session, {
      type: 'assistant_response',
      text: greeting,
    });

    // Convert to speech
    await this.textToSpeechStream(session, greeting);
  }

  /**
   * Notify client via WebSocket
   */
  private notifyClient(session: EconomyVoiceSession, message: any): void {
    if (session.clientWs.readyState === WebSocket.OPEN) {
      session.clientWs.send(JSON.stringify({
        ...message,
        timestamp: new Date().toISOString(),
      }));
    }
  }
}

// Export singleton instance
export const economyVoiceService = new EconomyVoiceService();
