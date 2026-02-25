/**
 * WebSocket Gateway for Economy Orientation Voice Service
 * Same as OrientationVoiceGateway but uses cheaper APIs (Whisper + TTS + GPT-4o-mini)
 *
 * Path: /ws/economy-orientation-voice
 * Cost: ~$0.20-0.50 per session (vs $4-5 for Realtime API)
 */

import { WebSocket, WebSocketServer } from 'ws';
import { Server } from 'http';
import { v4 as uuidv4 } from 'uuid';
import { economyOrientationService } from '../../services/economy-orientation';

export class EconomyOrientationGateway {
  private wss: WebSocketServer;

  constructor(server: Server) {
    // Use noServer mode to manually handle upgrades
    this.wss = new WebSocketServer({
      noServer: true,
      perMessageDeflate: false,
    });

    // Add error handler
    this.wss.on('error', (error) => {
      console.error('❌ Economy Orientation WebSocket Server error:', error);
    });

    // Handle upgrade requests for /ws/economy-orientation-voice path
    server.on('upgrade', (request, socket, head) => {
      const pathname = new URL(
        request.url || '',
        `http://${request.headers.host}`
      ).pathname;

      if (pathname === '/ws/economy-orientation-voice') {
        console.log('💰 Handling WebSocket upgrade for /ws/economy-orientation-voice (Economy Pari)');
        this.wss.handleUpgrade(request, socket, head, (ws) => {
          this.wss.emit('connection', ws, request);
        });
      }
      // Other paths are handled by other gateways
    });

    this.initialize();
  }

  private initialize() {
    this.wss.on('connection', (ws: WebSocket, req) => {
      console.log('💰 Client connected to Economy Orientation WebSocket');
      console.log('   Origin:', req.headers.origin);

      let sessionId: string | null = null;

      // Handle messages from client
      ws.on('message', async (message, isBinary) => {
        console.log('💰 Message received, isBinary:', isBinary, 'type:', typeof message);

        try {
          // Convert message to string
          const msgStr = message.toString();

          // Check if it looks like JSON (starts with {)
          if (msgStr.startsWith('{')) {
            console.log('💰 Received JSON message:', msgStr.substring(0, 200));

            const data = JSON.parse(msgStr);
            console.log('💰 Parsed message type:', data.type);

            await this.handleMessage(ws, data, sessionId, (newSessionId) => {
              sessionId = newSessionId;
            });
          } else {
            // Binary audio data
            if (sessionId) {
              console.log('💰 Received audio chunk, size:', message.length);
              economyOrientationService.addAudioChunk(sessionId, Buffer.from(message as ArrayBuffer));
            }
          }
        } catch (error) {
          console.error('❌ WebSocket message error:', error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      // Handle disconnect
      ws.on('close', (code, reason) => {
        console.log('🔴 Client disconnected from Economy Orientation WebSocket');
        console.log('   Code:', code);

        if (sessionId) {
          economyOrientationService.closeSession(sessionId);
        }
      });

      // Handle errors
      ws.on('error', (error) => {
        console.error('🔴 Economy Orientation WebSocket error:', error);
      });
    });

    console.log('✅ Economy Orientation Gateway initialized on /ws/economy-orientation-voice');
  }

  /**
   * Handle incoming messages
   */
  private async handleMessage(
    ws: WebSocket,
    data: any,
    sessionId: string | null,
    setSessionId: (id: string) => void
  ) {
    const { type, payload } = data;
    console.log(`💰 handleMessage called with type: ${type}`);

    switch (type) {
      case 'start_orientation_session':
        console.log('💰 Calling handleStartSession...');
        await this.handleStartSession(ws, payload, setSessionId);
        console.log('💰 handleStartSession completed');
        break;

      case 'audio_chunk':
        // Audio chunk as base64 in JSON
        if (sessionId && payload?.audio) {
          const audioBuffer = Buffer.from(payload.audio, 'base64');
          economyOrientationService.addAudioChunk(sessionId, audioBuffer);
        }
        break;

      case 'stop_recording':
        // User stopped speaking - process the audio
        if (sessionId) {
          await economyOrientationService.processAudio(sessionId);
        }
        break;

      case 'text_message':
        // Text input fallback
        if (sessionId && payload?.text) {
          await economyOrientationService.processText(sessionId, payload.text);
        }
        break;

      case 'next_section':
        // User requests next section
        if (sessionId) {
          await economyOrientationService.handleNextSection(sessionId);
        }
        break;

      case 'complete_orientation':
        // User wants to complete the orientation
        if (sessionId) {
          await economyOrientationService.completeOrientation(sessionId);
        }
        break;

      case 'end_session':
        if (sessionId) {
          economyOrientationService.closeSession(sessionId);
          this.send(ws, {
            type: 'session_ended',
            message: 'Session ended',
          });
        }
        break;

      default:
        console.log(`Unknown message type: ${type}`);
    }
  }

  /**
   * Start a new orientation session
   */
  private async handleStartSession(
    ws: WebSocket,
    payload: any,
    setSessionId: (id: string) => void
  ) {
    try {
      console.log('💰 handleStartSession called with payload:', payload);

      const sessionId = uuidv4();
      setSessionId(sessionId);

      const { employeeId = 'guest', employeeName = 'there' } = payload || {};

      console.log(`💰 Creating session for ${employeeName} (${employeeId})...`);

      // Create session
      await economyOrientationService.createSession(sessionId, employeeId, employeeName, ws);

      console.log(`✅ Economy orientation session created: ${sessionId}`);

      // Notify client that session is ready
      this.send(ws, {
        type: 'session_ready',
        sessionId,
        message: 'Economy orientation session ready',
        mode: 'economy',
        pricing: {
          whisper: '$0.006/min',
          tts: '$0.015/1K chars',
          gpt4omini: '$0.15-0.60/1M tokens',
          estimated: '~$0.20-0.50 per session',
        },
      });

      console.log('💰 Sending greeting...');

      // Send greeting and start orientation
      await economyOrientationService.sendGreeting(sessionId);

      console.log('💰 Greeting sent, notifying orientation started');

      // Notify that orientation has started
      this.send(ws, {
        type: 'orientation_started',
        sessionId,
        employeeName,
        message: 'Orientation session started',
      });

    } catch (error: any) {
      console.error('❌ Error starting economy orientation session:', error);

      // Send detailed error to client
      const errorMessage = error?.message || 'Failed to start session';
      const isQuotaError = errorMessage.includes('quota') ||
                          errorMessage.includes('rate_limit') ||
                          error?.status === 429;

      this.send(ws, {
        type: 'error',
        message: isQuotaError
          ? 'OpenAI API quota exceeded. Please add credits to your OpenAI account.'
          : errorMessage,
        errorType: isQuotaError ? 'quota_exceeded' : 'session_error',
      });
    }
  }

  /**
   * Send message to client
   */
  private send(ws: WebSocket, message: any) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          ...message,
          timestamp: new Date().toISOString(),
        })
      );
    }
  }

  /**
   * Send error to client
   */
  private sendError(ws: WebSocket, message: string) {
    this.send(ws, {
      type: 'error',
      error: message,
    });
  }

  /**
   * Shutdown gateway
   */
  shutdown() {
    console.log('🔴 Shutting down Economy Orientation Gateway');

    this.wss.clients.forEach((client) => {
      client.close();
    });

    this.wss.close();
  }
}
