import { WebSocket, WebSocketServer } from 'ws';
import { Server } from 'http';
import { realtimeVoiceService } from '../../services/RealtimeVoiceService';
import { v4 as uuidv4 } from 'uuid';

/**
 * WebSocket Gateway for OpenAI Realtime Voice API
 * Handles client connections and routes audio streams to/from OpenAI
 */
export class RealtimeVoiceGateway {
  private wss: WebSocketServer;

  constructor(server: Server) {
    // Use noServer mode to manually handle upgrades
    this.wss = new WebSocketServer({
      noServer: true,
      perMessageDeflate: false, // Disable compression to avoid RSV1 bit issues
    });

    // Add error handler for the WebSocket server
    this.wss.on('error', (error) => {
      console.error('❌ WebSocket Server error:', error);
    });

    // Handle upgrade requests for /ws/voice path
    server.on('upgrade', (request, socket, head) => {
      const pathname = new URL(request.url || '', `http://${request.headers.host}`).pathname;

      if (pathname === '/ws/voice') {
        console.log('🎙️ Handling WebSocket upgrade for /ws/voice');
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
      console.log('🎤 Client connected to realtime voice WebSocket');
      console.log('   Origin:', req.headers.origin);
      console.log('   URL:', req.url);

      // Don't send immediate message - wait for client to start session

      ws.on('message', async (message) => {
        try {
          const data = JSON.parse(message.toString());
          await this.handleMessage(ws, data);
        } catch (error) {
          console.error('WebSocket message error:', error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      ws.on('close', (code, reason) => {
        console.log('🔴 Client disconnected from voice WebSocket');
        console.log('   Code:', code);
        console.log('   Reason:', reason.toString());
        const sessionId = (ws as any).voiceSessionId;
        if (sessionId) {
          realtimeVoiceService.closeSession(sessionId);
        }
      });

      ws.on('error', (error) => {
        console.error('🔴 Voice WebSocket error:', error);
      });
    });

    console.log('✅ Realtime Voice Gateway initialized on /ws/voice');
  }

  private async handleMessage(ws: WebSocket, data: any) {
    const { type, payload } = data;

    switch (type) {
      case 'start_session':
        await this.handleStartSession(ws, payload);
        break;

      case 'audio_chunk':
        await this.handleAudioChunk(ws, payload);
        break;

      case 'commit_audio':
        this.handleCommitAudio(ws);
        break;

      case 'text_message':
        this.handleTextMessage(ws, payload);
        break;

      case 'end_session':
        this.handleEndSession(ws);
        break;

      default:
        this.sendError(ws, `Unknown message type: ${type}`);
    }
  }

  /**
   * Start a new realtime voice session
   */
  private async handleStartSession(ws: WebSocket, payload: any) {
    const { employeeId, sessionId: clientSessionId } = payload;

    try {
      // Generate unique voice session ID
      const voiceSessionId = clientSessionId || uuidv4();

      // Create realtime session
      const session = await realtimeVoiceService.createSession(
        voiceSessionId,
        employeeId || 'guest',
        ws
      );

      // Store session ID on WebSocket
      (ws as any).voiceSessionId = voiceSessionId;

      console.log(`✅ Voice session started: ${voiceSessionId}`);

      // Notify client that session is starting
      this.send(ws, {
        type: 'session_starting',
        payload: {
          sessionId: voiceSessionId,
          message: 'Connecting to voice service...',
        },
      });

    } catch (error: any) {
      console.error('Error starting voice session:', error);
      this.sendError(ws, error.message || 'Failed to start voice session');
    }
  }

  /**
   * Handle audio chunk from client microphone
   */
  private async handleAudioChunk(ws: WebSocket, payload: any) {
    const sessionId = (ws as any).voiceSessionId;
    if (!sessionId) {
      this.sendError(ws, 'No active session');
      return;
    }

    const { audio } = payload;
    if (!audio) {
      this.sendError(ws, 'No audio data provided');
      return;
    }

    try {
      // Forward audio chunk to OpenAI Realtime API
      realtimeVoiceService.sendAudioChunk(sessionId, audio);
    } catch (error: any) {
      console.error('Error handling audio chunk:', error);
      this.sendError(ws, 'Failed to process audio');
    }
  }

  /**
   * Manually commit audio buffer (for manual VAD)
   */
  private handleCommitAudio(ws: WebSocket) {
    const sessionId = (ws as any).voiceSessionId;
    if (!sessionId) {
      this.sendError(ws, 'No active session');
      return;
    }

    realtimeVoiceService.commitAudioBuffer(sessionId);
  }

  /**
   * Send text message (fallback or debugging)
   */
  private handleTextMessage(ws: WebSocket, payload: any) {
    const sessionId = (ws as any).voiceSessionId;
    if (!sessionId) {
      this.sendError(ws, 'No active session');
      return;
    }

    const { text } = payload;
    if (!text) {
      this.sendError(ws, 'No text provided');
      return;
    }

    realtimeVoiceService.sendTextMessage(sessionId, text);
  }

  /**
   * End voice session
   */
  private handleEndSession(ws: WebSocket) {
    const sessionId = (ws as any).voiceSessionId;
    if (!sessionId) {
      return;
    }

    realtimeVoiceService.closeSession(sessionId);
    (ws as any).voiceSessionId = null;

    this.send(ws, {
      type: 'session_ended',
      payload: {
        message: 'Voice session ended',
      },
    });

    console.log(`✅ Voice session ended: ${sessionId}`);
  }

  /**
   * Send message to specific client
   */
  private send(ws: WebSocket, message: any) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        ...message,
        timestamp: new Date().toISOString(),
      }));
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
   * Cleanup on server shutdown
   */
  shutdown() {
    console.log('🔴 Shutting down Realtime Voice Gateway');
    this.wss.clients.forEach((client) => {
      const sessionId = (client as any).voiceSessionId;
      if (sessionId) {
        realtimeVoiceService.closeSession(sessionId);
      }
      client.close();
    });
    this.wss.close();
  }
}
