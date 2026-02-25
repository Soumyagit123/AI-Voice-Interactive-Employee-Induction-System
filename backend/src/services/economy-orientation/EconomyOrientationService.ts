/**
 * Economy Orientation Voice Service
 * Same functionality as OrientationRealtimeService but using cheaper APIs:
 * - Whisper: Speech-to-Text ($0.006/min) instead of Realtime API
 * - GPT-4o-mini: AI responses ($0.15/$0.60 per 1M tokens)
 * - TTS: Text-to-Speech ($0.015/1K chars)
 *
 * Cost comparison:
 * - Realtime API: ~$4-5 per session
 * - This approach: ~$0.20-0.50 per session (10x cheaper!)
 */

import OpenAI from 'openai';
import { WebSocket } from 'ws';
import { sessionStateManager, OrientationSessionState } from '../orientation-realtime/SessionStateManager';
import { generatePariSystemPrompt, PariConfig, DEFAULT_PARI_CONFIG } from '../orientation-realtime/pariSystemPrompt';
import { vectorStoreService } from '../../core/services/VectorStoreService';

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Session state for Economy Voice
export interface EconomyOrientationSession {
  sessionId: string;
  employeeId: string;
  employeeName: string;
  clientWs: WebSocket;
  conversationHistory: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  isProcessing: boolean;
  audioChunks: Buffer[];
  lastActivityTime: number;
  currentPhase: 'welcome' | 'sections' | 'closing' | 'qa' | 'farewell' | 'completed';
  closingState: {
    summarySpoken: boolean;
    questionsAsked: boolean;
    farewellSpoken: boolean;
  };
}

/**
 * Generate economy-optimized system prompt for orientation
 */
function generateEconomySystemPrompt(config: PariConfig, sessionState: OrientationSessionState): string {
  const sections = sessionState.sections.map((s, i) => `${i + 1}. ${s.title}`).join('\n');

  return `You are Pari, a warm and engaging HR orientation guide at ${config.companyName}.

## Your Mission
Guide ${config.employeeName} through their HR orientation in a warm, professional manner.

## Communication Style
- Speak naturally and conversationally, like a friendly colleague
- Be warm, enthusiastic, and welcoming
- Use simple language, avoid corporate jargon
- Keep responses concise (2-4 sentences for general chat, longer for section content)

## Current Orientation Sections:
${sections}

## Important Rules:
1. When presenting a section, speak ALL the content provided - don't summarize or skip parts
2. After completing each section's content, pause briefly for questions
3. Use natural transitions between sections: "Now let's move on to...", "Great, next up is..."
4. At the end of all sections, summarize what was covered and ask for final questions
5. Only mark complete after delivering a proper farewell

## Handling Questions:
- If the user asks a question, answer it using the provided context
- After answering, continue with the current section or move to the next one
- Be helpful and thorough in your answers

You're not a robot reading a script. You're a friendly colleague helping someone feel welcome on their first day!`;
}

/**
 * Economy Orientation Service
 * Manages HR Orientation sessions using standard OpenAI APIs (cheaper alternative)
 */
class EconomyOrientationService {
  private sessions: Map<string, EconomyOrientationSession> = new Map();

  /**
   * Create a new orientation session
   */
  async createSession(
    sessionId: string,
    employeeId: string,
    employeeName: string,
    clientWs: WebSocket
  ): Promise<EconomyOrientationSession> {
    console.log(`💰 Creating economy orientation session: ${sessionId} for ${employeeName}`);

    // Create session state using existing SessionStateManager
    const sessionState = await sessionStateManager.createSession(sessionId, employeeId, employeeName);

    // Build Pari config
    const pariConfig: PariConfig = {
      ...DEFAULT_PARI_CONFIG,
      employeeName,
      companyName: process.env.COMPANY_NAME || 'our company',
    };

    // Create economy session
    const session: EconomyOrientationSession = {
      sessionId,
      employeeId,
      employeeName,
      clientWs,
      conversationHistory: [
        { role: 'system', content: generateEconomySystemPrompt(pariConfig, sessionState) }
      ],
      isProcessing: false,
      audioChunks: [],
      lastActivityTime: Date.now(),
      currentPhase: 'welcome',
      closingState: {
        summarySpoken: false,
        questionsAsked: false,
        farewellSpoken: false,
      },
    };

    this.sessions.set(sessionId, session);
    console.log(`📋 Economy session created with ${sessionState.sections.length} sections`);

    return session;
  }

  /**
   * Get session by ID
   */
  getSession(sessionId: string): EconomyOrientationSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Close and cleanup session
   */
  closeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      sessionStateManager.closeSession(sessionId);
      this.sessions.delete(sessionId);
      console.log(`📞 Economy orientation session closed: ${sessionId}`);
    }
  }

  /**
   * Add audio chunk to accumulator
   */
  addAudioChunk(sessionId: string, audioData: Buffer): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    session.audioChunks.push(audioData);
    session.lastActivityTime = Date.now();
  }

  /**
   * Process accumulated audio - transcribe and generate response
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
      session.audioChunks = [];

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
        transcript,
      });

      // 3. Process user input and get response
      await this.processUserInput(sessionId, transcript);

    } catch (error: any) {
      console.error(`❌ Error processing audio:`, error);
      session.isProcessing = false;
      this.notifyClient(session, {
        type: 'error',
        message: error.message || 'Failed to process audio',
      });
    }
  }

  /**
   * Process text input (user typed message)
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
        transcript: text,
      });

      await this.processUserInput(sessionId, text);

    } catch (error: any) {
      console.error(`❌ Error processing text:`, error);
      session.isProcessing = false;
      this.notifyClient(session, {
        type: 'error',
        message: error.message || 'Failed to process text',
      });
    }
  }

  /**
   * Process user input and generate AI response
   */
  private async processUserInput(sessionId: string, userInput: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    // Add user message to history
    session.conversationHistory.push({ role: 'user', content: userInput });

    // Check if this is a question that needs KB search
    const isQuestion = this.isQuestion(userInput);
    let contextInfo = '';

    if (isQuestion) {
      // Search knowledge base
      try {
        const results = await vectorStoreService.searchKnowledgeBase(userInput, 3);
        if (results && (results as any[]).length > 0) {
          contextInfo = '\n\n[CONTEXT FROM KNOWLEDGE BASE]\n' +
            (results as any[]).map((r: any, i: number) => `Source ${i + 1}: ${r.content}`).join('\n\n');

          // Add Q&A to session state
          sessionStateManager.addQAHistory(sessionId, userInput, 'Answered from KB', []);
        }
      } catch (error) {
        console.error('KB search error:', error);
      }
    }

    // Build prompt with context
    const currentSection = sessionStateManager.getCurrentSection(sessionId);
    const sessionState = sessionStateManager.getSession(sessionId);
    const progress = sessionStateManager.getProgress(sessionId);

    let situationContext = '';
    if (currentSection && sessionState) {
      situationContext = `\n\n[CURRENT SITUATION]
Current section: ${currentSection.title} (${progress.currentSection}/${progress.totalSections})
Phase: ${session.currentPhase}
${session.currentPhase === 'sections' ? `\nSection content to present:\n${currentSection.content}` : ''}`;
    }

    // Create completion with context
    const messages = [
      ...session.conversationHistory.slice(0, 1), // System prompt
      { role: 'system' as const, content: situationContext + contextInfo },
      ...session.conversationHistory.slice(1), // Conversation history
    ];

    // Get AI response
    console.log(`🤖 Getting AI response...`);
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: messages as any,
      max_tokens: 1000,
      temperature: 0.7,
    });

    const assistantResponse = response.choices[0]?.message?.content || 'I apologize, I could not generate a response.';

    console.log(`💬 Assistant: "${assistantResponse.substring(0, 100)}..."`);
    this.notifyClient(session, {
      type: 'assistant_response',
      text: assistantResponse,
    });

    // Add to history
    session.conversationHistory.push({ role: 'assistant', content: assistantResponse });

    // Convert to speech
    console.log(`🔊 Converting to speech...`);
    await this.textToSpeechStream(session, assistantResponse);

    session.isProcessing = false;
    this.notifyClient(session, { type: 'processing_ended' });
  }

  /**
   * Send greeting and start orientation
   */
  async sendGreeting(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    const sessionState = sessionStateManager.getSession(sessionId);
    if (!sessionState) return;

    try {
      // Send initial section info to client
      const firstSection = sessionState.sections[0];
      if (firstSection) {
        this.notifyClient(session, {
          type: 'section_changed',
          sectionId: firstSection.id,
          title: firstSection.title,
          slideUrl: firstSection.slideUrl,
          mediaType: firstSection.mediaType,
          sectionNumber: 1,
          totalSections: sessionState.sections.length,
          progress: 0,
        });
      }

      // Generate welcome message
      const greeting = `Hi ${session.employeeName}! I'm Pari, and I'll be your guide through today's orientation. I'm really excited to welcome you to ${process.env.COMPANY_NAME || 'our company'}!

Over the next little while, I'll walk you through everything you need to know - from company culture to benefits to all the practical stuff that'll help you hit the ground running.

Feel free to jump in with questions anytime - I'm here to help! Ready? Let's dive in!

${firstSection ? `Let's start with ${firstSection.title}.\n\n${firstSection.content}` : ''}`;

      // Add to history
      session.conversationHistory.push({ role: 'assistant', content: greeting });
      session.currentPhase = 'sections';

      // Send text first
      this.notifyClient(session, {
        type: 'assistant_response',
        text: greeting,
      });

      // Then send audio
      await this.textToSpeechStream(session, greeting);

    } catch (error: any) {
      console.error(`❌ Error in sendGreeting:`, error);
      // Re-throw so Gateway can handle it
      throw error;
    }
  }

  /**
   * Advance to next section
   */
  async advanceSection(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    const result = sessionStateManager.advanceToNextSection(sessionId);

    if (result.isLast) {
      // All sections complete - move to closing
      session.currentPhase = 'closing';
      this.notifyClient(session, {
        type: 'all_sections_complete',
        progress: 100,
      });
      return;
    }

    if (result.section) {
      // Send new section info to client
      this.notifyClient(session, {
        type: 'section_changed',
        sectionId: result.section.id,
        title: result.section.title,
        slideUrl: result.section.slideUrl,
        mediaType: result.section.mediaType,
        sectionNumber: sessionStateManager.getProgress(sessionId).currentSection,
        totalSections: sessionStateManager.getProgress(sessionId).totalSections,
        progress: result.progress,
      });

      // Generate transition message
      const transitions = [
        `Alright, now let's move on to ${result.section.title}.`,
        `Great! Next up, let's talk about ${result.section.title}.`,
        `Okay, moving forward - let's discuss ${result.section.title}.`,
        `Perfect! Now I'd like to cover ${result.section.title}.`,
      ];
      const transition = transitions[Math.floor(Math.random() * transitions.length)];

      const sectionMessage = `${transition}\n\n${result.section.content}`;

      // Add to history
      session.conversationHistory.push({ role: 'assistant', content: sectionMessage });

      // Send to client
      this.notifyClient(session, {
        type: 'assistant_response',
        text: sectionMessage,
      });

      // Convert to speech
      await this.textToSpeechStream(session, sectionMessage);
    }
  }

  /**
   * Handle user request to move to next section
   */
  async handleNextSection(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session || session.isProcessing) return;

    session.isProcessing = true;
    await this.advanceSection(sessionId);
    session.isProcessing = false;
  }

  /**
   * Complete the orientation with farewell
   */
  async completeOrientation(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    const result = sessionStateManager.markComplete(sessionId);
    session.currentPhase = 'completed';

    const farewell = `Wonderful! Well, ${session.employeeName}, that brings us to the end of your orientation!

I really hope you found this session helpful and that you feel more prepared for your exciting journey here with us.

Remember, the first few weeks are all about learning, exploring, and settling in. Don't hesitate to ask questions - that's what we're here for!

Your manager and team are ready to support you every step of the way. And of course, HR is always just a message away if you need anything at all.

We are truly excited to have you join our team! Welcome aboard, ${session.employeeName}! I wish you an amazing first day and a wonderful, fulfilling career here.

Take care, and goodbye for now! Best of luck!`;

    // Add to history
    session.conversationHistory.push({ role: 'assistant', content: farewell });

    // Notify client
    this.notifyClient(session, {
      type: 'assistant_response',
      text: farewell,
    });

    this.notifyClient(session, {
      type: 'orientation_completed',
      summary: result.summary,
      duration: result.duration,
      questionsAsked: result.questionsAsked,
    });

    // Convert to speech
    await this.textToSpeechStream(session, farewell);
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
   * Convert text to speech and send to client
   */
  private async textToSpeechStream(session: EconomyOrientationSession, text: string): Promise<void> {
    try {
      // Notify client that Pari is speaking
      this.notifyClient(session, {
        type: 'speaking_started',
      });

      console.log(`🔊 Calling OpenAI TTS API...`);

      const response = await openai.audio.speech.create({
        model: 'tts-1',
        voice: 'shimmer', // Warm, friendly female voice (same as Pari)
        input: text,
        response_format: 'mp3',
      });

      const audioBuffer = await response.arrayBuffer();
      const audioBase64 = Buffer.from(audioBuffer).toString('base64');

      // Send audio to client
      this.notifyClient(session, {
        type: 'audio_response',
        audio: audioBase64,
        format: 'mp3',
      });

      console.log(`✅ Audio response sent (${audioBuffer.byteLength} bytes)`);

    } catch (error: any) {
      console.error(`❌ TTS error:`, error);

      // Check for quota/rate limit errors
      const errorMessage = error?.message || error?.error?.message || 'Failed to generate speech';
      const isQuotaError = errorMessage.includes('quota') ||
                          errorMessage.includes('rate_limit') ||
                          errorMessage.includes('insufficient_quota') ||
                          error?.status === 429;

      if (isQuotaError) {
        this.notifyClient(session, {
          type: 'error',
          message: 'OpenAI API quota exceeded. Please add credits to your OpenAI account or wait for quota reset.',
          errorType: 'quota_exceeded',
        });
      } else {
        this.notifyClient(session, {
          type: 'error',
          message: `Speech generation failed: ${errorMessage}`,
          errorType: 'tts_error',
        });
      }

      throw new Error(isQuotaError ? 'OpenAI quota exceeded' : 'Failed to generate speech');
    }
  }

  /**
   * Check if text is a question
   */
  private isQuestion(text: string): boolean {
    const lowerText = text.toLowerCase().trim();
    const questionWords = ['what', 'where', 'when', 'why', 'how', 'who', 'which', 'can', 'could', 'would', 'should', 'do', 'does', 'is', 'are'];
    const startsWithQuestion = questionWords.some(w => lowerText.startsWith(w + ' '));
    const endsWithQuestion = lowerText.endsWith('?');
    return startsWithQuestion || endsWithQuestion;
  }

  /**
   * Notify client via WebSocket
   */
  private notifyClient(session: EconomyOrientationSession, message: any): void {
    if (session.clientWs.readyState === WebSocket.OPEN) {
      session.clientWs.send(JSON.stringify({
        ...message,
        timestamp: new Date().toISOString(),
      }));
    }
  }
}

// Export singleton instance
export const economyOrientationService = new EconomyOrientationService();
