import { WebSocket, WebSocketServer } from 'ws';
import { Server } from 'http';
import { sessionRepository } from '../../data/repositories/SessionRepository';
import { questionRepository } from '../../data/repositories/QuestionRepository';
import { pluginManager } from '../../core/plugins/PluginManager';
import { vectorStoreService } from '../../core/services/VectorStoreService';

/**
 * WebSocket Gateway for real-time orientation updates
 */
export class OrientationGateway {
  private wss: WebSocketServer;
  private sessions: Map<string, Set<WebSocket>> = new Map();

  constructor(server: Server) {
    // Use noServer mode to manually handle upgrades
    this.wss = new WebSocketServer({
      noServer: true,
      perMessageDeflate: false,
    });

    // Handle upgrade requests for /ws/orientation path
    server.on('upgrade', (request, socket, head) => {
      const pathname = new URL(request.url || '', `http://${request.headers.host}`).pathname;

      if (pathname === '/ws/orientation') {
        console.log('📋 Handling WebSocket upgrade for /ws/orientation');
        this.wss.handleUpgrade(request, socket, head, (ws) => {
          this.wss.emit('connection', ws, request);
        });
      }
    });

    this.initialize();
  }

  private initialize() {
    this.wss.on('connection', (ws: WebSocket, req) => {
      console.log('🔌 Client connected to orientation WebSocket');
      console.log('   Origin:', req.headers.origin);
      console.log('   URL:', req.url);

      ws.on('message', async (message) => {
        try {
          const data = JSON.parse(message.toString());
          console.log('📨 Received message:', data.type);
          await this.handleMessage(ws, data);
        } catch (error) {
          console.error('WebSocket message error:', error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      ws.on('close', (code, reason) => {
        console.log('🔌 Client disconnected');
        console.log('   Code:', code);
        console.log('   Reason:', reason.toString());
        this.removeClientFromAllSessions(ws);
      });

      ws.on('error', (error) => {
        console.error('🔴 WebSocket error:', error);
      });

      // Don't send welcome message - wait for client to send first message
      console.log('✅ WebSocket connection established, waiting for client message');
    });

    this.wss.on('error', (error) => {
      console.error('🔴 WebSocket Server error:', error);
    });
  }

  private async handleMessage(ws: WebSocket, data: any) {
    const { type, payload } = data;

    switch (type) {
      case 'join_session':
        await this.handleJoinSession(ws, payload.sessionId);
        break;

      case 'submit_question':
        await this.handleSubmitQuestion(ws, payload);
        break;

      case 'pause_session':
        await this.handlePauseSession(payload.sessionId);
        break;

      case 'resume_session':
        await this.handleResumeSession(payload.sessionId);
        break;

      default:
        this.sendError(ws, `Unknown message type: ${type}`);
    }
  }

  /**
   * Handle client joining a session
   */
  private async handleJoinSession(ws: WebSocket, sessionId: string) {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, new Set());
    }

    this.sessions.get(sessionId)!.add(ws);
    (ws as any).sessionId = sessionId;

    // Send session state - only fetch from DB if it's a valid UUID
    let session = null;
    if (sessionId !== 'demo' && sessionId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      try {
        session = await sessionRepository.findById(sessionId);
      } catch (error) {
        console.error('Error fetching session:', error);
      }
    }

    this.send(ws, {
      type: 'session_joined',
      payload: {
        session,
        sessionId,
        isDemo: sessionId === 'demo',
      },
    });

    console.log(`Client joined session: ${sessionId}`);
  }

  /**
   * Handle question submission
   */
  private async handleSubmitQuestion(ws: WebSocket, payload: any) {
    const { sessionId, employeeId, questionText, isVoice, audioBlob } = payload;
    const isDemo = sessionId === 'demo';

    try {
      // Pause session (skip for demo)
      if (!isDemo) {
        await sessionRepository.pauseSession(sessionId, 'question');
      }

      // Transcribe if voice question using OpenAI Whisper
      let finalQuestionText = questionText;
      if (isVoice && audioBlob) {
        try {
          const OpenAI = (await import('openai')).default;
          const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

          // Convert base64 to buffer
          const audioBuffer = Buffer.from(audioBlob, 'base64');

          // Save temporarily as webm file
          const fs = await import('fs/promises');
          const path = await import('path');
          const tempFilePath = path.join(process.cwd(), 'output', `temp_${Date.now()}.webm`);
          await fs.writeFile(tempFilePath, audioBuffer);

          // Transcribe using Whisper
          const transcription = await openai.audio.transcriptions.create({
            file: await import('fs').then(fs => fs.createReadStream(tempFilePath)),
            model: 'whisper-1',
          });

          finalQuestionText = transcription.text;

          // Clean up temp file
          await fs.unlink(tempFilePath);

          console.log(`🎤 Transcribed: "${finalQuestionText}"`);
        } catch (error) {
          console.error('STT error:', error);
          throw new Error('Failed to transcribe audio');
        }
      }

      // Save question (skip for demo)
      let question: any = {
        id: isDemo ? `demo-q-${Date.now()}` : undefined,
        question_text: finalQuestionText,
        section_number: payload.sectionNumber || 0,
        status: 'pending',
      };

      if (!isDemo) {
        question = await questionRepository.create({
          session_id: sessionId,
          employee_id: employeeId,
          question_text: finalQuestionText,
          section_number: payload.sectionNumber || 0,
          status: 'pending',
        });
      }

      // Broadcast question to all participants
      this.broadcast(sessionId, {
        type: 'question_asked',
        payload: { question: { ...question, question_text: finalQuestionText } },
      });

      // Use OpenAI Agent to answer question with RAG
      const { orientationAgent } = await import('../../core/agents/OrientationAgent');
      const { answer, audioUrl, sources } = await orientationAgent.answerQuestion(finalQuestionText);

      // Update question with answer (skip for demo)
      if (!isDemo) {
        await questionRepository.answerQuestion(question.id, answer);
      }

      // Broadcast answer
      this.broadcast(sessionId, {
        type: 'question_answered',
        payload: {
          questionId: question.id,
          answer,
          audioUrl, // OpenAI TTS audio file
          sources, // Source documents used
        },
      });

      // Resume session (skip for demo)
      if (!isDemo) {
        await sessionRepository.resumeSession(sessionId);
      }

      this.broadcast(sessionId, {
        type: 'session_resumed',
        payload: {},
      });

    } catch (error: any) {
      console.error('Question handling error:', error);
      this.sendError(ws, error.message);
    }
  }

  /**
   * Handle session pause
   */
  private async handlePauseSession(sessionId: string) {
    await sessionRepository.pauseSession(sessionId, 'manual');
    this.broadcast(sessionId, {
      type: 'session_paused',
      payload: { reason: 'manual' },
    });
  }

  /**
   * Handle session resume
   */
  private async handleResumeSession(sessionId: string) {
    await sessionRepository.resumeSession(sessionId);
    this.broadcast(sessionId, {
      type: 'session_resumed',
      payload: {},
    });
  }

  /**
   * Broadcast message to all clients in a session
   */
  private broadcast(sessionId: string, message: any) {
    const clients = this.sessions.get(sessionId);
    if (!clients) return;

    const payload = JSON.stringify({
      ...message,
      timestamp: new Date().toISOString(),
    });

    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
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
   * Remove client from all sessions
   */
  private removeClientFromAllSessions(ws: WebSocket) {
    this.sessions.forEach((clients) => {
      clients.delete(ws);
    });
  }
}
