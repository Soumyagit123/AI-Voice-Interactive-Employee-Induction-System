import OpenAI from 'openai';
import { WebSocket } from 'ws';
import { vectorStoreService } from '../core/services/VectorStoreService';

export interface RealtimeSession {
  sessionId: string;
  ws: WebSocket;
  realtimeWs: WebSocket | null;
  employeeId: string;
  conversationHistory: Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
  }>;
  isActive: boolean;
}

/**
 * Service for managing OpenAI Realtime API voice sessions
 * Provides real-time bidirectional audio streaming with sub-second latency
 */
export class RealtimeVoiceService {
  private openai: OpenAI;
  private sessions: Map<string, RealtimeSession> = new Map();
  private readonly REALTIME_API_URL = 'wss://api.openai.com/v1/realtime';
  private readonly MODEL = 'gpt-4o-realtime-preview-2024-12-17';

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  /**
   * Create a new realtime voice session
   */
  async createSession(
    sessionId: string,
    employeeId: string,
    clientWs: WebSocket
  ): Promise<RealtimeSession> {
    console.log(`🎙️  Creating realtime voice session: ${sessionId}`);

    // Create session object
    const session: RealtimeSession = {
      sessionId,
      employeeId,
      ws: clientWs,
      realtimeWs: null,
      conversationHistory: [],
      isActive: true,
    };

    this.sessions.set(sessionId, session);

    // Connect to OpenAI Realtime API
    await this.connectToRealtimeAPI(session);

    return session;
  }

  /**
   * Connect to OpenAI Realtime API WebSocket
   */
  private async connectToRealtimeAPI(session: RealtimeSession): Promise<void> {
    const url = `${this.REALTIME_API_URL}?model=${this.MODEL}`;

    // Use WebSocket subprotocol for authentication (headers don't work with 'ws' library)
    // This is the correct way to authenticate with OpenAI Realtime API from Node.js
    const realtimeWs = new WebSocket(url, [
      'realtime',
      `openai-insecure-api-key.${process.env.OPENAI_API_KEY}`,
      'openai-beta.realtime-v1'
    ]);

    session.realtimeWs = realtimeWs;

    // Handle connection opened
    realtimeWs.on('open', () => {
      console.log(`✅ Connected to OpenAI Realtime API for session: ${session.sessionId}`);

      // Configure session with instructions and tools
      this.configureSession(session);
    });

    // Handle messages from OpenAI
    realtimeWs.on('message', async (data: Buffer) => {
      try {
        const event = JSON.parse(data.toString());
        await this.handleRealtimeEvent(session, event);
      } catch (error) {
        console.error('Error parsing realtime event:', error);
      }
    });

    // Handle errors
    realtimeWs.on('error', (error) => {
      console.error(`❌ Realtime WebSocket error for session ${session.sessionId}:`, error);
      this.notifyClient(session, {
        type: 'error',
        message: 'Connection error with voice service',
      });
    });

    // Handle connection close
    realtimeWs.on('close', () => {
      console.log(`🔴 Realtime connection closed for session: ${session.sessionId}`);
      session.isActive = false;
    });
  }

  /**
   * Configure the realtime session with instructions and tools
   */
  private configureSession(session: RealtimeSession): void {
    const config = {
      type: 'session.update',
      session: {
        modalities: ['text', 'audio'],
        instructions: `You are a friendly, conversational HR Assistant named "Assistant". You help employees with ANY questions they have - about HR topics, general greetings, or anything else.

IMPORTANT - How to behave:
1. ALWAYS respond to the user, even for simple greetings like "Hello", "Hi", "Hey Assistant"
2. Be warm, friendly, and conversational - like talking to a helpful colleague
3. When someone greets you, greet them back warmly and ask how you can help
4. For HR-related questions, use the search_knowledge_base tool to find accurate information
5. If you can't find information in the knowledge base, say so honestly and offer alternatives
6. Keep responses natural and conversational, not robotic

Example interactions:
- User: "Hello" → "Hello! I'm your HR Assistant. How can I help you today?"
- User: "Hi assistant" → "Hi there! Great to hear from you. What would you like to know?"
- User: "What's the leave policy?" → [Search knowledge base and provide answer]
- User: "How are you?" → "I'm doing well, thank you for asking! How can I assist you today?"

You have access to the company's HR knowledge base for topics like:
- Leave policies and time off
- Benefits and compensation
- Company procedures and guidelines
- Work schedules and attendance
- Any other HR-related documentation

Remember: ALWAYS respond to the user. Never stay silent. If someone speaks to you, acknowledge them and respond appropriately.`,
        voice: 'alloy', // Options: alloy, echo, fable, onyx, nova, shimmer
        input_audio_format: 'pcm16',
        output_audio_format: 'pcm16',
        input_audio_transcription: {
          model: 'whisper-1',
        },
        turn_detection: {
          type: 'server_vad', // Server-side Voice Activity Detection
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 800, // Increased to allow more natural pauses
        },
        tools: [
          {
            type: 'function',
            name: 'search_knowledge_base',
            description: 'Search the HR knowledge base for information about company policies, procedures, benefits, and other HR-related topics. Use this when the user asks questions about HR topics, policies, or company information. Do NOT use for simple greetings or casual conversation.',
            parameters: {
              type: 'object',
              properties: {
                query: {
                  type: 'string',
                  description: 'The search query to find relevant information. Should be specific and related to HR topics like leave policy, benefits, procedures, etc.',
                },
                max_results: {
                  type: 'number',
                  description: 'Maximum number of results to return (default: 3)',
                  default: 3,
                },
              },
              required: ['query'],
            },
          },
        ],
        tool_choice: 'auto',
      },
    };

    session.realtimeWs?.send(JSON.stringify(config));
    console.log(`⚙️  Session configured for: ${session.sessionId}`);

    // Send initial greeting to start the conversation
    this.sendInitialGreeting(session);
  }

  /**
   * Send an initial greeting to prompt the user
   */
  private sendInitialGreeting(session: RealtimeSession): void {
    // Create a system message to prompt the assistant to greet the user
    const greetingPrompt = {
      type: 'conversation.item.create',
      item: {
        type: 'message',
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: '[SYSTEM: The user just connected to the voice chat. Please greet them warmly and ask how you can help them today. Keep it brief and friendly.]',
          },
        ],
      },
    };

    // Send the greeting prompt
    setTimeout(() => {
      session.realtimeWs?.send(JSON.stringify(greetingPrompt));
      session.realtimeWs?.send(JSON.stringify({ type: 'response.create' }));
      console.log('📣 Sent initial greeting prompt');
    }, 1000);
  }

  /**
   * Handle events from OpenAI Realtime API
   */
  private async handleRealtimeEvent(session: RealtimeSession, event: any): Promise<void> {
    console.log(`📥 Realtime event: ${event.type}`);

    switch (event.type) {
      case 'session.created':
        this.notifyClient(session, {
          type: 'session_ready',
          message: 'Voice session is ready. You can start speaking!',
        });
        break;

      case 'session.updated':
        console.log('Session configuration updated');
        break;

      case 'conversation.item.created':
        // New conversation item (user or assistant message)
        if (event.item?.role && event.item?.content) {
          this.addToHistory(session, event.item.role, event.item.content);
        }
        break;

      case 'input_audio_buffer.speech_started':
        this.notifyClient(session, {
          type: 'speech_started',
          message: 'Listening...',
        });
        break;

      case 'input_audio_buffer.speech_stopped':
        this.notifyClient(session, {
          type: 'speech_stopped',
          message: 'Processing...',
        });
        break;

      case 'conversation.item.input_audio_transcription.completed':
        // User's speech has been transcribed
        const userTranscript = event.transcript;
        console.log(`👤 User said: "${userTranscript}"`);
        this.notifyClient(session, {
          type: 'user_transcript',
          transcript: userTranscript,
        });
        this.addToHistory(session, 'user', userTranscript);
        break;

      case 'response.audio.delta':
        // Streaming audio response from assistant
        if (event.delta) {
          this.notifyClient(session, {
            type: 'audio_delta',
            audio: event.delta, // Base64 encoded PCM16 audio
          });
        }
        break;

      case 'response.audio_transcript.delta':
        // Streaming text transcript of assistant's response
        if (event.delta) {
          this.notifyClient(session, {
            type: 'transcript_delta',
            text: event.delta,
          });
        }
        break;

      case 'response.audio_transcript.done':
        // Complete transcript of assistant's response
        const assistantTranscript = event.transcript;
        console.log(`🤖 Assistant said: "${assistantTranscript}"`);
        this.notifyClient(session, {
          type: 'assistant_transcript',
          transcript: assistantTranscript,
        });
        this.addToHistory(session, 'assistant', assistantTranscript);
        break;

      case 'response.function_call_arguments.done':
        // Tool call completed - execute the function
        await this.handleFunctionCall(session, event);
        break;

      case 'response.done':
        console.log('Response completed');
        break;

      case 'error':
        console.error('Realtime API error:', event.error);
        this.notifyClient(session, {
          type: 'error',
          message: event.error?.message || 'An error occurred',
        });
        break;

      case 'rate_limits.updated':
        console.log('Rate limits updated:', event.rate_limits);
        break;
    }
  }

  /**
   * Handle function/tool calls from the assistant
   */
  private async handleFunctionCall(session: RealtimeSession, event: any): Promise<void> {
    const { name, call_id, arguments: args } = event;

    console.log(`🔧 Function call: ${name}`, args);

    try {
      let result: any;

      if (name === 'search_knowledge_base') {
        const { query, max_results = 3 } = JSON.parse(args);

        // Search the knowledge base
        const searchResults = await vectorStoreService.searchKnowledgeBase(query, max_results);

        result = {
          success: true,
          results: searchResults.map((doc: any) => ({
            title: doc.title,
            content: doc.content,
            category: doc.category,
            similarity: doc.similarity,
          })),
          count: searchResults.length,
        };

        console.log(`✅ Knowledge base search completed: ${searchResults.length} results`);
      } else {
        result = {
          success: false,
          error: `Unknown function: ${name}`,
        };
      }

      // Send function result back to Realtime API
      const response = {
        type: 'conversation.item.create',
        item: {
          type: 'function_call_output',
          call_id: call_id,
          output: JSON.stringify(result),
        },
      };

      session.realtimeWs?.send(JSON.stringify(response));

      // Trigger response generation
      session.realtimeWs?.send(JSON.stringify({ type: 'response.create' }));

    } catch (error) {
      console.error('Error executing function:', error);

      // Send error back
      const errorResponse = {
        type: 'conversation.item.create',
        item: {
          type: 'function_call_output',
          call_id: call_id,
          output: JSON.stringify({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
          }),
        },
      };

      session.realtimeWs?.send(JSON.stringify(errorResponse));
    }
  }

  /**
   * Send audio chunk from client to OpenAI
   */
  sendAudioChunk(sessionId: string, audioChunk: string): void {
    const session = this.sessions.get(sessionId);
    if (!session || !session.realtimeWs) {
      console.error(`Session not found or not connected: ${sessionId}`);
      return;
    }

    const event = {
      type: 'input_audio_buffer.append',
      audio: audioChunk, // Base64 encoded PCM16 audio
    };

    session.realtimeWs.send(JSON.stringify(event));
  }

  /**
   * Manually commit the audio buffer (optional, for manual VAD)
   */
  commitAudioBuffer(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session || !session.realtimeWs) {
      return;
    }

    session.realtimeWs.send(JSON.stringify({ type: 'input_audio_buffer.commit' }));
  }

  /**
   * Send a text message (for debugging or text-based fallback)
   */
  sendTextMessage(sessionId: string, text: string): void {
    const session = this.sessions.get(sessionId);
    if (!session || !session.realtimeWs) {
      return;
    }

    const event = {
      type: 'conversation.item.create',
      item: {
        type: 'message',
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: text,
          },
        ],
      },
    };

    session.realtimeWs.send(JSON.stringify(event));
    session.realtimeWs.send(JSON.stringify({ type: 'response.create' }));
  }

  /**
   * Close a session
   */
  closeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return;
    }

    console.log(`🔴 Closing voice session: ${sessionId}`);

    session.isActive = false;
    session.realtimeWs?.close();

    this.notifyClient(session, {
      type: 'session_closed',
      message: 'Voice session ended',
    });

    this.sessions.delete(sessionId);
  }

  /**
   * Get session by ID
   */
  getSession(sessionId: string): RealtimeSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Get conversation history
   */
  getConversationHistory(sessionId: string): RealtimeSession['conversationHistory'] {
    const session = this.sessions.get(sessionId);
    return session?.conversationHistory || [];
  }

  /**
   * Add message to conversation history
   */
  private addToHistory(
    session: RealtimeSession,
    role: 'user' | 'assistant',
    content: string
  ): void {
    session.conversationHistory.push({
      role,
      content,
      timestamp: new Date(),
    });
  }

  /**
   * Send notification to client WebSocket
   */
  private notifyClient(session: RealtimeSession, data: any): void {
    try {
      if (session.ws.readyState === WebSocket.OPEN) {
        session.ws.send(JSON.stringify(data));
      }
    } catch (error) {
      console.error('Error sending to client:', error);
    }
  }

  /**
   * Cleanup all sessions on shutdown
   */
  shutdown(): void {
    console.log('🔴 Shutting down RealtimeVoiceService');

    for (const [sessionId, session] of this.sessions.entries()) {
      this.closeSession(sessionId);
    }

    this.sessions.clear();
  }
}

export const realtimeVoiceService = new RealtimeVoiceService();
