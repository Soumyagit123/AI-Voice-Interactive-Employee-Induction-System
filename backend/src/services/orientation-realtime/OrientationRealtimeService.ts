/**
 * Orientation Realtime Voice Service
 * Manages OpenAI Realtime API connections for HR Orientation sessions
 */

import { WebSocket } from 'ws';
import { sessionStateManager } from './SessionStateManager';
import {
  orientationToolHandlers,
  ORIENTATION_TOOLS,
} from './OrientationToolHandlers';
import { getRealtimeSessionConfig, PariConfig } from './pariSystemPrompt';

export interface OrientationRealtimeSession {
  sessionId: string;
  employeeId: string;
  employeeName: string;
  clientWs: WebSocket;
  realtimeWs: WebSocket | null;
  isActive: boolean;
  createdAt: Date;
}

/**
 * Service for managing HR Orientation Voice sessions using OpenAI Realtime API
 */
export class OrientationRealtimeService {
  private sessions: Map<string, OrientationRealtimeSession> = new Map();
  private readonly REALTIME_API_URL = 'wss://api.openai.com/v1/realtime';
  private readonly MODEL = 'gpt-4o-realtime-preview-2024-12-17';

  /**
   * Create a new orientation session
   */
  async createSession(
    sessionId: string,
    employeeId: string,
    employeeName: string,
    clientWs: WebSocket
  ): Promise<OrientationRealtimeSession> {
    console.log(
      `🎙️ Creating orientation session: ${sessionId} for ${employeeName}`
    );

    // Create session state
    await sessionStateManager.createSession(sessionId, employeeId, employeeName);

    // Set up tool handlers for this session and reset state
    orientationToolHandlers.setClientConnection(clientWs, sessionId);
    orientationToolHandlers.resetState();

    // Create session object
    const session: OrientationRealtimeSession = {
      sessionId,
      employeeId,
      employeeName,
      clientWs,
      realtimeWs: null,
      isActive: true,
      createdAt: new Date(),
    };

    this.sessions.set(sessionId, session);

    // Connect to OpenAI Realtime API
    await this.connectToRealtimeAPI(session);

    return session;
  }

  /**
   * Connect to OpenAI Realtime API WebSocket
   */
  private async connectToRealtimeAPI(
    session: OrientationRealtimeSession
  ): Promise<void> {
    const url = `${this.REALTIME_API_URL}?model=${this.MODEL}`;

    console.log(`🔌 Connecting to OpenAI Realtime API for session: ${session.sessionId}`);

    // Use WebSocket subprotocol for authentication
    const realtimeWs = new WebSocket(url, [
      'realtime',
      `openai-insecure-api-key.${process.env.OPENAI_API_KEY}`,
      'openai-beta.realtime-v1',
    ]);

    session.realtimeWs = realtimeWs;

    // Handle connection opened
    realtimeWs.on('open', () => {
      console.log(
        `✅ Connected to OpenAI Realtime API for session: ${session.sessionId}`
      );

      // Configure session with Pari's personality and tools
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
      console.error(
        `❌ Realtime WebSocket error for session ${session.sessionId}:`,
        error
      );
      this.notifyClient(session, {
        type: 'error',
        message: 'Connection error with voice service',
        code: 'REALTIME_CONNECTION_ERROR',
      });
    });

    // Handle connection close
    realtimeWs.on('close', (code, reason) => {
      console.log(
        `🔴 Realtime connection closed for session: ${session.sessionId}`
      );
      console.log(`   Code: ${code}, Reason: ${reason.toString()}`);
      session.isActive = false;
    });
  }

  /**
   * Configure the session with Pari's personality and tools
   */
  private configureSession(session: OrientationRealtimeSession): void {
    const pariConfig: Partial<PariConfig> = {
      employeeName: session.employeeName,
      companyName: process.env.COMPANY_NAME || 'our company',
    };

    const sessionConfig = getRealtimeSessionConfig(pariConfig);

    const config = {
      type: 'session.update',
      session: {
        ...sessionConfig,
        tools: ORIENTATION_TOOLS,
      },
    };

    session.realtimeWs?.send(JSON.stringify(config));
    console.log(`⚙️ Session configured with Pari personality for: ${session.sessionId}`);

    // Send initial prompt to start the orientation
    this.sendInitialPrompt(session);
  }

  /**
   * Send initial prompt to start the orientation
   */
  private sendInitialPrompt(session: OrientationRealtimeSession): void {
    // Create a system message to start the orientation
    const startPrompt = {
      type: 'conversation.item.create',
      item: {
        type: 'message',
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: `[SYSTEM: Orientation session started. ${session.employeeName} is connected and ready.]

YOUR MISSION: Deliver a smooth, professional HR orientation like a real human would.

=== CRITICAL RULES ===

1. NEVER GET INTERRUPTED BY NOISE
   - Background sounds, "mmm", "okay", coughs = IGNORE, keep speaking
   - Only stop for CLEAR questions with question words ("What about...?", "How do I...?")
   - If unsure if something was a question, KEEP SPEAKING

2. COMPLETE ALL SECTION CONTENT
   - You MUST speak 100% of each section's content
   - The system will BLOCK you from advancing if you skip content
   - If interrupted by real question: answer it, then call get_section_content_reminder to continue

3. NO "ANY QUESTIONS?" AFTER EVERY SECTION
   - Save Q&A for the END of the entire orientation
   - After each section, just move on smoothly

4. PROPER CLOSING SEQUENCE (After last section)
   - Call begin_closing_sequence
   - Summarize what you covered
   - Ask for final questions and WAIT 15-20 seconds for response
   - If they have questions, answer them all
   - When they say no questions (or silent 15-20 sec), deliver FULL farewell speech
   - Only after farewell speech, call mark_orientation_complete(farewellSpoken: true)

=== START NOW ===
1. Give a warm, enthusiastic welcome (about 15-20 seconds)
2. Then call get_current_section to get the first topic

Begin your welcome now!]`,
          },
        ],
      },
    };

    // Send the prompt after a brief delay to ensure session is ready
    setTimeout(() => {
      session.realtimeWs?.send(JSON.stringify(startPrompt));
      session.realtimeWs?.send(JSON.stringify({ type: 'response.create' }));
      console.log('📣 Sent orientation start prompt');

      // Initialize timing - this ensures first section change respects the timing protection
      orientationToolHandlers.initializeSessionTiming();

      // Notify client that session is starting (but no slide yet)
      this.notifyClient(session, {
        type: 'orientation_started',
        sessionId: session.sessionId,
        employeeName: session.employeeName,
        message: 'Orientation session started',
      });
    }, 1500);
  }

  /**
   * Handle events from OpenAI Realtime API
   */
  private async handleRealtimeEvent(
    session: OrientationRealtimeSession,
    event: any
  ): Promise<void> {
    // Log event type (reduce verbosity for audio deltas)
    if (event.type !== 'response.audio.delta') {
      console.log(`📥 [${session.sessionId}] Event: ${event.type}`);
    }

    switch (event.type) {
      case 'session.created':
        this.notifyClient(session, {
          type: 'session_ready',
          message: 'Voice session is ready',
        });
        break;

      case 'session.updated':
        console.log('Session configuration updated');
        break;

      case 'input_audio_buffer.speech_started':
        this.notifyClient(session, {
          type: 'user_speaking',
          message: 'Listening...',
        });
        break;

      case 'input_audio_buffer.speech_stopped':
        this.notifyClient(session, {
          type: 'user_stopped',
          message: 'Processing...',
        });
        break;

      case 'conversation.item.input_audio_transcription.completed':
        const userTranscript = event.transcript;
        console.log(`👤 User said: "${userTranscript}"`);
        this.notifyClient(session, {
          type: 'user_transcript',
          transcript: userTranscript,
        });
        break;

      case 'response.audio.delta':
        // Stream audio to client
        if (event.delta) {
          // When audio starts, check if there's a pending section to display
          // This ensures the slide changes when Pari actually starts speaking
          // IMPORTANT: This is protected by time checks in sendPendingSectionToClient
          const slideChanged = orientationToolHandlers.sendPendingSectionToClient();
          if (slideChanged) {
            console.log(`🎯 [${session.sessionId}] Slide change triggered by audio delta`);
          }

          this.notifyClient(session, {
            type: 'audio_delta',
            audio: event.delta,
          });
        }
        break;

      case 'response.audio_transcript.delta':
        // Stream transcript to client
        if (event.delta) {
          this.notifyClient(session, {
            type: 'transcript_delta',
            text: event.delta,
          });
        }
        break;

      case 'response.audio_transcript.done':
        // Complete transcript
        const assistantTranscript = event.transcript;
        console.log(`🤖 Pari said: "${assistantTranscript?.substring(0, 100)}..."`);
        this.notifyClient(session, {
          type: 'assistant_transcript',
          transcript: assistantTranscript,
        });
        break;

      case 'response.function_call_arguments.done':
        // Tool call - execute it
        await this.handleToolCall(session, event);
        break;

      case 'response.done':
        // DEBUG: Log full response details to diagnose issues
        const response = event.response;
        if (response) {
          console.log(`📊 [${session.sessionId}] Response status: ${response.status}`);
          if (response.status !== 'completed') {
            console.log(`⚠️ Response details:`, JSON.stringify(response, null, 2));
          }
          if (response.status_details) {
            console.log(`📋 Status details:`, JSON.stringify(response.status_details, null, 2));

            // Check for quota/billing errors and notify client
            if (response.status === 'failed' && response.status_details?.error) {
              const error = response.status_details.error;
              if (error.code === 'insufficient_quota' || error.type === 'insufficient_quota') {
                this.notifyClient(session, {
                  type: 'error',
                  message: 'OpenAI API quota exceeded. Please add credits to your OpenAI account or wait for quota reset.',
                  errorType: 'quota_exceeded',
                  code: error.code,
                });
              } else {
                this.notifyClient(session, {
                  type: 'error',
                  message: error.message || 'An error occurred with the AI service',
                  errorType: 'api_error',
                  code: error.code,
                });
              }
            }
          }
          // Log output items for debugging
          if (response.output && response.output.length === 0) {
            console.log(`⚠️ [${session.sessionId}] Response has no output items!`);
          }
        }
        this.notifyClient(session, {
          type: 'response_done',
        });
        break;

      case 'conversation.item.input_audio_transcription.failed':
        // DEBUG: Log transcription failure details
        console.error(`❌ [${session.sessionId}] Transcription failed:`, JSON.stringify(event.error || event, null, 2));
        break;

      case 'error':
        console.error('❌ Realtime API error:', event.error);
        this.notifyClient(session, {
          type: 'error',
          message: event.error?.message || 'An error occurred',
          code: event.error?.code || 'UNKNOWN_ERROR',
        });
        break;

      case 'rate_limits.updated':
        // Log rate limits for monitoring
        console.log('Rate limits:', event.rate_limits);
        break;
    }
  }

  /**
   * Handle tool/function calls from the assistant
   */
  private async handleToolCall(
    session: OrientationRealtimeSession,
    event: any
  ): Promise<void> {
    const { name, call_id, arguments: argsString } = event;

    console.log(`🔧 [${session.sessionId}] Tool call: ${name}`);
    console.log(`   Args: ${argsString}`);

    try {
      const args = JSON.parse(argsString || '{}');

      // Execute the tool
      const result = await orientationToolHandlers.executeTool(
        name,
        args,
        session.sessionId
      );

      // Log tool result
      console.log(`   Result success: ${result.success}`);
      if (!result.success && result.error) {
        console.log(`   Error: ${result.error}`);
      }

      // Send result back to OpenAI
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

      console.log(`✅ Tool ${name} executed successfully`);
    } catch (error) {
      console.error(`❌ Tool execution error for ${name}:`, error);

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
      session.realtimeWs?.send(JSON.stringify({ type: 'response.create' }));
    }
  }

  /**
   * Send audio chunk from client to OpenAI
   */
  sendAudioChunk(sessionId: string, audioChunk: string): void {
    const session = this.sessions.get(sessionId);
    if (!session || !session.realtimeWs || !session.isActive) {
      return;
    }

    // Only send if WebSocket is fully connected
    if (session.realtimeWs.readyState !== WebSocket.OPEN) {
      return;
    }

    const event = {
      type: 'input_audio_buffer.append',
      audio: audioChunk,
    };

    session.realtimeWs.send(JSON.stringify(event));
  }

  /**
   * Send text message (fallback input)
   */
  sendTextMessage(sessionId: string, text: string): void {
    const session = this.sessions.get(sessionId);
    if (!session || !session.realtimeWs || !session.isActive) {
      return;
    }

    // Only send if WebSocket is fully connected
    if (session.realtimeWs.readyState !== WebSocket.OPEN) {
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

    // Notify client
    this.notifyClient(session, {
      type: 'user_transcript',
      transcript: text,
      isText: true,
    });
  }

  /**
   * Close a session
   */
  closeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    console.log(`🔴 Closing orientation session: ${sessionId}`);

    session.isActive = false;
    session.realtimeWs?.close();

    // Clean up session state
    sessionStateManager.closeSession(sessionId);

    this.notifyClient(session, {
      type: 'session_ended',
      message: 'Orientation session ended',
    });

    this.sessions.delete(sessionId);
  }

  /**
   * Get session by ID
   */
  getSession(sessionId: string): OrientationRealtimeSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Send notification to client WebSocket
   */
  private notifyClient(
    session: OrientationRealtimeSession,
    data: any
  ): void {
    try {
      if (session.clientWs.readyState === WebSocket.OPEN) {
        session.clientWs.send(
          JSON.stringify({
            ...data,
            timestamp: new Date().toISOString(),
          })
        );
      }
    } catch (error) {
      console.error('Error sending to client:', error);
    }
  }

  /**
   * Shutdown all sessions
   */
  shutdown(): void {
    console.log('🔴 Shutting down OrientationRealtimeService');

    this.sessions.forEach((_, sessionId) => {
      this.closeSession(sessionId);
    });

    this.sessions.clear();
  }
}

// Export singleton instance
export const orientationRealtimeService = new OrientationRealtimeService();
