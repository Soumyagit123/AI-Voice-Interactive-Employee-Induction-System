/**
 * WebSocket Gateway for HR Orientation Voice Agent
 * Handles client connections and routes to OrientationRealtimeService
 */

import { WebSocket, WebSocketServer } from 'ws';
import { Server } from 'http';
import { v4 as uuidv4 } from 'uuid';
import { orientationRealtimeService } from '../../services/orientation-realtime';

/**
 * WebSocket Gateway for Pari - HR Orientation Voice Agent
 * Path: /ws/orientation-voice
 */
export class OrientationVoiceGateway {
  private wss: WebSocketServer;

  constructor(server: Server) {
    // Use noServer mode to manually handle upgrades
    this.wss = new WebSocketServer({
      noServer: true,
      perMessageDeflate: false,
    });

    // Add error handler
    this.wss.on('error', (error) => {
      console.error('❌ Orientation Voice WebSocket Server error:', error);
    });

    // Handle upgrade requests for /ws/orientation-voice path
    server.on('upgrade', (request, socket, head) => {
      const pathname = new URL(
        request.url || '',
        `http://${request.headers.host}`
      ).pathname;

      if (pathname === '/ws/orientation-voice') {
        console.log('🎙️ Handling WebSocket upgrade for /ws/orientation-voice');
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
      console.log('🎤 Client connected to Orientation Voice WebSocket');
      console.log('   Origin:', req.headers.origin);
      console.log('   URL:', req.url);

      // Handle messages from client
      ws.on('message', async (message) => {
        try {
          const data = JSON.parse(message.toString());
          await this.handleMessage(ws, data);
        } catch (error) {
          console.error('WebSocket message error:', error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      // Handle disconnect
      ws.on('close', (code, reason) => {
        console.log('🔴 Client disconnected from Orientation Voice WebSocket');
        console.log('   Code:', code);
        console.log('   Reason:', reason.toString());

        const sessionId = (ws as any).orientationSessionId;
        if (sessionId) {
          orientationRealtimeService.closeSession(sessionId);
        }
      });

      // Handle errors
      ws.on('error', (error) => {
        console.error('🔴 Orientation Voice WebSocket error:', error);
      });
    });

    console.log('✅ Orientation Voice Gateway initialized on /ws/orientation-voice');
  }

  /**
   * Handle incoming messages
   */
  private async handleMessage(ws: WebSocket, data: any) {
    const { type, payload } = data;

    switch (type) {
      case 'start_orientation_session':
        await this.handleStartSession(ws, payload);
        break;

      case 'audio_chunk':
        this.handleAudioChunk(ws, payload);
        break;

      case 'text_message':
        this.handleTextMessage(ws, payload);
        break;

      case 'end_session':
        this.handleEndSession(ws);
        break;

      default:
        console.log(`Unknown message type: ${type}`);
        this.sendError(ws, `Unknown message type: ${type}`);
    }
  }

  /**
   * Start a new orientation session
   */
  private async handleStartSession(ws: WebSocket, payload: any) {
    const { employeeId, employeeName, sessionId: clientSessionId } = payload;

    try {
      // Generate or use provided session ID
      const sessionId = clientSessionId || uuidv4();

      // Create session
      const session = await orientationRealtimeService.createSession(
        sessionId,
        employeeId || 'guest',
        employeeName || 'there',
        ws
      );

      // Store session ID on WebSocket
      (ws as any).orientationSessionId = sessionId;

      console.log(`✅ Orientation session started: ${sessionId}`);

      // Notify client
      this.send(ws, {
        type: 'session_starting',
        payload: {
          sessionId,
          employeeName: session.employeeName,
          message: 'Connecting to Pari...',
        },
      });
    } catch (error: any) {
      console.error('Error starting orientation session:', error);
      this.sendError(ws, error.message || 'Failed to start session');
    }
  }

  /**
   * Handle audio chunk from client
   */
  private handleAudioChunk(ws: WebSocket, payload: any) {
    const sessionId = (ws as any).orientationSessionId;
    if (!sessionId) {
      // Silently ignore audio before session is ready - don't show error
      console.debug('Audio received before session ready, ignoring...');
      return;
    }

    const { audio } = payload;
    if (!audio) {
      return;
    }

    orientationRealtimeService.sendAudioChunk(sessionId, audio);
  }

  /**
   * Handle text message (fallback input)
   */
  private handleTextMessage(ws: WebSocket, payload: any) {
    const sessionId = (ws as any).orientationSessionId;
    if (!sessionId) {
      this.sendError(ws, 'No active session');
      return;
    }

    const { text } = payload;
    if (!text) {
      this.sendError(ws, 'No text provided');
      return;
    }

    orientationRealtimeService.sendTextMessage(sessionId, text);
  }

  /**
   * Handle session end
   */
  private handleEndSession(ws: WebSocket) {
    const sessionId = (ws as any).orientationSessionId;
    if (!sessionId) {
      return;
    }

    orientationRealtimeService.closeSession(sessionId);
    (ws as any).orientationSessionId = null;

    this.send(ws, {
      type: 'session_ended',
      payload: {
        message: 'Orientation session ended',
      },
    });

    console.log(`✅ Orientation session ended: ${sessionId}`);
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
    console.log('🔴 Shutting down Orientation Voice Gateway');

    this.wss.clients.forEach((client) => {
      const sessionId = (client as any).orientationSessionId;
      if (sessionId) {
        orientationRealtimeService.closeSession(sessionId);
      }
      client.close();
    });

    this.wss.close();
  }
}
