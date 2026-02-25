/**
 * WebSocket Gateway for Economy Voice Service
 * Uses regular OpenAI APIs (Whisper + TTS + GPT-4o-mini) - 10x cheaper than Realtime API
 *
 * Path: /ws/economy-voice
 */

import { WebSocket, WebSocketServer } from 'ws';
import { Server } from 'http';
import { v4 as uuidv4 } from 'uuid';
import { economyVoiceService } from '../../services/EconomyVoiceService';

export class EconomyVoiceGateway {
  private wss: WebSocketServer;

  constructor(server: Server) {
    // Use noServer mode to manually handle upgrades
    this.wss = new WebSocketServer({
      noServer: true,
      perMessageDeflate: false,
    });

    // Add error handler
    this.wss.on('error', (error) => {
      console.error('❌ Economy Voice WebSocket Server error:', error);
    });

    // Handle upgrade requests for /ws/economy-voice path
    server.on('upgrade', (request, socket, head) => {
      const pathname = new URL(
        request.url || '',
        `http://${request.headers.host}`
      ).pathname;

      if (pathname === '/ws/economy-voice') {
        console.log('💰 Handling WebSocket upgrade for /ws/economy-voice (Economy Mode)');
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
      console.log('💰 Client connected to Economy Voice WebSocket');
      console.log('   Origin:', req.headers.origin);

      let sessionId: string | null = null;

      // Handle messages from client
      ws.on('message', async (message) => {
        try {
          // Check if it's binary data (audio)
          if (Buffer.isBuffer(message)) {
            if (sessionId) {
              economyVoiceService.addAudioChunk(sessionId, message);
            }
            return;
          }

          // Parse JSON message
          const data = JSON.parse(message.toString());
          await this.handleMessage(ws, data, sessionId, (newSessionId) => {
            sessionId = newSessionId;
          });
        } catch (error) {
          console.error('WebSocket message error:', error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      // Handle disconnect
      ws.on('close', (code, reason) => {
        console.log('🔴 Client disconnected from Economy Voice WebSocket');
        console.log('   Code:', code);

        if (sessionId) {
          economyVoiceService.closeSession(sessionId);
        }
      });

      // Handle errors
      ws.on('error', (error) => {
        console.error('🔴 Economy Voice WebSocket error:', error);
      });
    });

    console.log('✅ Economy Voice Gateway initialized on /ws/economy-voice');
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

    switch (type) {
      case 'start_session':
        await this.handleStartSession(ws, payload, setSessionId);
        break;

      case 'audio_chunk':
        // Audio chunk as base64 in JSON
        if (sessionId && payload?.audio) {
          const audioBuffer = Buffer.from(payload.audio, 'base64');
          economyVoiceService.addAudioChunk(sessionId, audioBuffer);
        }
        break;

      case 'stop_recording':
        // User stopped speaking - process the audio
        if (sessionId) {
          await economyVoiceService.processAudio(sessionId);
        }
        break;

      case 'text_message':
        // Text input fallback
        if (sessionId && payload?.text) {
          await economyVoiceService.processText(sessionId, payload.text);
        }
        break;

      case 'end_session':
        if (sessionId) {
          economyVoiceService.closeSession(sessionId);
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
   * Start a new session
   */
  private async handleStartSession(
    ws: WebSocket,
    payload: any,
    setSessionId: (id: string) => void
  ) {
    try {
      const sessionId = uuidv4();
      setSessionId(sessionId);

      // Create session
      economyVoiceService.createSession(sessionId, ws);

      console.log(`✅ Economy voice session started: ${sessionId}`);

      // Notify client
      this.send(ws, {
        type: 'session_ready',
        sessionId,
        message: 'Economy voice session ready',
        mode: 'economy',
        pricing: {
          whisper: '$0.006/min',
          tts: '$0.015/1K chars',
          gpt4omini: '$0.15-0.60/1M tokens',
          estimated: '~$0.20-0.50 per session',
        },
      });

      // Send greeting
      await economyVoiceService.sendGreeting(sessionId);

    } catch (error: any) {
      console.error('Error starting economy voice session:', error);
      this.sendError(ws, error.message || 'Failed to start session');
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
    console.log('🔴 Shutting down Economy Voice Gateway');

    this.wss.clients.forEach((client) => {
      client.close();
    });

    this.wss.close();
  }
}
