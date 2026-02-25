# OpenAI Realtime Voice Agent Migration Plan

## Executive Summary

This document outlines the complete migration from the current Web Speech API + WebSocket implementation to OpenAI's Realtime Voice Agent SDK for a world-class conversational AI experience.

**Goal**: Transform the Voice Podcast AI into a production-ready, real-time voice agent with <2s latency, natural interruption handling, and streaming responses.

---

## Table of Contents

1. [Current State Analysis](#current-state-analysis)
2. [Target Architecture](#target-architecture)
3. [Gap Analysis](#gap-analysis)
4. [Implementation Phases](#implementation-phases)
5. [Detailed Implementation Steps](#detailed-implementation-steps)
6. [Testing & Validation](#testing--validation)
7. [Rollback Plan](#rollback-plan)

---

## Current State Analysis

### Current Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (React)                          │
├─────────────────────────────────────────────────────────────┤
│  VoiceActivation.tsx                                         │
│  ├─ Web Speech API (SpeechRecognition)                      │
│  ├─ Wake word detection: "Hello Assistant"                  │
│  ├─ 2-second silence detection                              │
│  └─ Emits: onQuestionDetected(text)                         │
│                                                               │
│  AudioPlayer.tsx                                             │
│  ├─ HTML5 <audio> element                                   │
│  ├─ Plays pre-generated MP3 files                           │
│  └─ No streaming support                                    │
└─────────────────────────────────────────────────────────────┘
                            │
                            │ WebSocket
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    BACKEND (Node.js)                         │
├─────────────────────────────────────────────────────────────┤
│  OrientationGateway (WebSocket Handler)                     │
│  ├─ Receives: submit_question message                       │
│  ├─ Calls: orientationAgent.answerQuestion()                │
│  └─ Sends: question_answered + audioUrl                     │
│                                                               │
│  OrientationAgent                                            │
│  ├─ RAG Search (VectorStoreService)                         │
│  ├─ OpenAI GPT-4 (text generation)                          │
│  ├─ OpenAI TTS (audio synthesis)                            │
│  └─ Returns: {answer, audioUrl, sources}                    │
│                                                               │
│  Plugins:                                                    │
│  ├─ OpenAI Whisper (STT)                                    │
│  └─ OpenAI TTS (tts-1-hd)                                   │
└─────────────────────────────────────────────────────────────┘
```

### Current Performance Metrics

| Metric | Current Value | Issue |
|--------|---------------|-------|
| **End-to-end Latency** | 10-15 seconds | Too slow |
| **Transcription** | 1-2 seconds | Acceptable |
| **RAG Search** | 0.5-1 second | Acceptable |
| **LLM Generation** | 3-5 seconds | Slow |
| **TTS Synthesis** | 2-3 seconds | Slow |
| **Audio Download** | 1-2 seconds | Unnecessary |
| **Interruption** | Not supported | Missing |
| **Turn-taking** | Manual (2s silence) | Unreliable |

### Current Problems

1. **Infinite Restart Loop**
   - Voice recognition restarts continuously after each question
   - Logs show: "🔄 Restarting voice recognition..." in loop
   - Caused by: `recognition.onend()` always triggering restart

2. **High Latency**
   - Sequential processing: Transcribe → RAG → LLM → TTS → File
   - User waits 10-15 seconds per question
   - No streaming = poor UX

3. **No Streaming**
   - Complete response generated before playback
   - User sees/hears nothing during processing
   - Feels unresponsive

4. **Manual Turn-Taking**
   - Relies on 2-second silence detection
   - False positives (triggers on pauses)
   - False negatives (misses short questions)

5. **No Interruption Handling**
   - User cannot interrupt agent mid-response
   - Must wait for complete answer
   - Unnatural conversation flow

6. **Browser Dependency**
   - Web Speech API not available in all browsers
   - Safari, Firefox have limited support
   - Mobile browsers unreliable

---

## Target Architecture

### OpenAI Realtime Voice Agent Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (React)                          │
├─────────────────────────────────────────────────────────────┤
│  RealtimeVoiceChat.tsx                                       │
│  ├─ WebRTC PeerConnection                                   │
│  ├─ MediaStream (microphone input)                          │
│  ├─ HTMLAudioElement (streaming output)                     │
│  ├─ Real-time audio visualization                           │
│  └─ Conversation state management                           │
│                                                               │
│  useRealtimeVoice.ts (Custom Hook)                          │
│  ├─ WebRTC signaling via WebSocket                          │
│  ├─ Audio stream management                                 │
│  ├─ Connection state tracking                               │
│  └─ Event handlers                                          │
└─────────────────────────────────────────────────────────────┘
                            │
                  WebRTC + WebSocket (Signaling)
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    BACKEND (Node.js)                         │
├─────────────────────────────────────────────────────────────┤
│  RealtimeVoiceGateway (WebSocket + WebRTC)                  │
│  ├─ Handles: WebRTC signaling (offer/answer/ICE)            │
│  ├─ Manages: Voice session lifecycle                        │
│  ├─ Routes: Audio streams to Realtime API                   │
│  └─ Emits: Conversation events                              │
│                                                               │
│  RealtimeVoiceService                                        │
│  ├─ RealtimeAgent (OpenAI SDK)                              │
│  ├─ RealtimeSession (connection to OpenAI)                  │
│  ├─ Tools: search_knowledge, get_employee_info              │
│  ├─ Streaming audio input/output                            │
│  └─ Built-in VAD for turn-taking                            │
│                                                               │
│  Tools (Function Calls):                                     │
│  ├─ search_knowledge (RAG)                                  │
│  ├─ get_employee_info                                       │
│  └─ mark_section_complete                                   │
└─────────────────────────────────────────────────────────────┘
                            │
                            │ WebSocket
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              OpenAI Realtime API                             │
├─────────────────────────────────────────────────────────────┤
│  Model: gpt-4o-realtime-preview-2024-12-17                  │
│  ├─ Input: Streaming audio (PCM16)                          │
│  ├─ Output: Streaming audio (PCM16)                         │
│  ├─ Built-in VAD (Voice Activity Detection)                 │
│  ├─ Function calling support                                │
│  └─ Interruption handling                                   │
└─────────────────────────────────────────────────────────────┘
```

### Target Performance Metrics

| Metric | Target Value | Improvement |
|--------|--------------|-------------|
| **End-to-end Latency** | 1-2 seconds | 5-7x faster |
| **Time to First Audio** | <500ms | Real-time |
| **Interruption Response** | Immediate | New feature |
| **Turn-taking** | Automatic (VAD) | More reliable |
| **Streaming** | Yes | Better UX |
| **Browser Support** | 95%+ (WebRTC) | Universal |

---

## Gap Analysis

### What We Have

✅ OpenAI SDK integration (`@openai/agents@0.3.4`)
✅ WebSocket infrastructure
✅ RAG knowledge base (pgvector)
✅ Plugin architecture
✅ Database schema
✅ Frontend component structure

### What We Need to Add

❌ **OpenAI Realtime SDK** (`@openai/agents` with Realtime support)
❌ **WebRTC transport layer** (backend + frontend)
❌ **Realtime session management**
❌ **Tool definitions** (for function calling)
❌ **Streaming audio handling**
❌ **Connection state management**
❌ **Audio format conversion** (if needed)

### What We Need to Replace

🔄 **VoiceActivation.tsx** → **RealtimeVoiceChat.tsx**
🔄 **AudioPlayer.tsx** → (Integrated into RealtimeVoiceChat)
🔄 **OrientationGateway** → **RealtimeVoiceGateway**
🔄 **OrientationAgent** → **RealtimeVoiceService**

### What We Can Keep

✅ Database schema
✅ VectorStoreService (RAG)
✅ Plugins (as reference)
✅ UI layout
✅ Progress tracking
✅ Document upload

---

## Implementation Phases

### Phase 1: Setup & Dependencies (Est: 30 minutes)

**Goal**: Install required packages and verify setup

**Tasks**:
1. Install OpenAI Realtime SDK (backend)
2. Install WebRTC dependencies (backend)
3. Install simple-peer (frontend)
4. Update environment variables
5. Verify OpenAI API access

### Phase 2: Backend - Realtime Voice Service (Est: 2 hours)

**Goal**: Create core voice service with OpenAI Realtime API

**Tasks**:
1. Create `RealtimeVoiceService.ts`
2. Initialize RealtimeAgent with instructions
3. Configure audio settings (PCM16)
4. Define tools (search_knowledge, etc.)
5. Implement session lifecycle methods
6. Add event handlers

### Phase 3: Backend - WebRTC Gateway (Est: 2 hours)

**Goal**: Handle WebRTC signaling and audio streaming

**Tasks**:
1. Create `RealtimeVoiceGateway.ts`
2. Implement WebRTC offer/answer handling
3. Handle ICE candidate exchange
4. Route audio streams to Realtime API
5. Manage voice session state
6. Add error handling

### Phase 4: Backend - Tool Integration (Est: 1 hour)

**Goal**: Integrate RAG and other functions as tools

**Tasks**:
1. Create `KnowledgeSearchTool.ts`
2. Create `EmployeeInfoTool.ts`
3. Create `ProgressTrackingTool.ts`
4. Register tools with RealtimeAgent
5. Test tool execution

### Phase 5: Frontend - WebRTC Voice Component (Est: 2 hours)

**Goal**: Build real-time voice UI component

**Tasks**:
1. Create `RealtimeVoiceChat.tsx`
2. Initialize WebRTC PeerConnection
3. Handle microphone access
4. Stream audio to backend
5. Play streaming audio responses
6. Add visual feedback

### Phase 6: Frontend - State Management Hook (Est: 1 hour)

**Goal**: Create reusable voice interaction hook

**Tasks**:
1. Create `useRealtimeVoice.ts`
2. Implement connection lifecycle
3. Handle signaling messages
4. Manage conversation state
5. Expose event callbacks

### Phase 7: Integration & Testing (Est: 2 hours)

**Goal**: Connect all pieces and test end-to-end

**Tasks**:
1. Update orientation page to use new component
2. Test voice session creation
3. Test conversation flow
4. Test interruption handling
5. Test tool calls (RAG)
6. Measure latency

### Phase 8: Optimization & Polish (Est: 1 hour)

**Goal**: Improve performance and UX

**Tasks**:
1. Optimize audio quality settings
2. Add loading states
3. Add error recovery
4. Add conversation history UI
5. Add connection status indicator

---

## Detailed Implementation Steps

### STEP 1: Install Dependencies

#### Backend Dependencies

```bash
cd backend
npm install @openai/agents@latest
npm install simple-peer wrtc
npm install @types/simple-peer --save-dev
```

**Files Modified**:
- `backend/package.json`

#### Frontend Dependencies

```bash
cd frontend
npm install simple-peer
npm install @types/simple-peer --save-dev
```

**Files Modified**:
- `frontend/package.json`

---

### STEP 2: Create Realtime Voice Service (Backend)

#### File: `backend/src/core/services/RealtimeVoiceService.ts`

**Purpose**: Core service managing OpenAI Realtime sessions

**Key Responsibilities**:
- Initialize RealtimeAgent with orientation instructions
- Configure audio formats (PCM16, 24kHz)
- Define tools for RAG and employee data
- Manage session lifecycle
- Handle audio streaming

**Implementation**:

```typescript
import { RealtimeAgent, RealtimeSession } from '@openai/agents/realtime';
import { tool } from '@openai/agents';
import { z } from 'zod';
import { VectorStoreService } from './VectorStoreService';

export class RealtimeVoiceService {
  private vectorStore: VectorStoreService;
  private sessions: Map<string, RealtimeSession> = new Map();

  constructor() {
    this.vectorStore = new VectorStoreService();
  }

  /**
   * Create a new voice agent for orientation
   */
  private createOrientationAgent(): RealtimeAgent {
    const searchKnowledgeTool = tool({
      name: 'search_knowledge',
      description: 'Search the HR knowledge base for policy information',
      parameters: z.object({
        query: z.string().describe('The search query'),
        limit: z.number().optional().describe('Max results (default: 3)')
      }),
      execute: async ({ query, limit = 3 }) => {
        const results = await this.vectorStore.searchKnowledgeBase(query, limit);
        return {
          results: results.map((r: any) => ({
            title: r.title,
            content: r.content,
            similarity: r.similarity
          }))
        };
      }
    });

    const agent = new RealtimeAgent({
      name: 'HR Orientation Assistant',
      instructions: `You are a friendly and knowledgeable HR orientation assistant for new employees.

Your role:
- Welcome new employees warmly
- Answer questions about company policies, benefits, and procedures
- Use the search_knowledge tool when you need specific policy details
- Be conversational and natural - this is a voice conversation
- Keep responses concise but informative (2-3 sentences unless asked for more)
- If you don't know something, admit it and offer to connect them with HR

Guidelines:
- Speak naturally, as if talking to a person
- Use "you" and "we" to be personable
- Pause naturally between thoughts
- Don't read long lists verbatim - summarize key points
- Ask follow-up questions if clarification is needed`,
      tools: [searchKnowledgeTool],
      model: 'gpt-4o-realtime-preview-2024-12-17'
    });

    return agent;
  }

  /**
   * Create a new voice session for an employee
   */
  async createSession(sessionId: string, employeeId: string): Promise<RealtimeSession> {
    const agent = this.createOrientationAgent();

    const session = new RealtimeSession(agent, {
      config: {
        inputAudioFormat: 'pcm16',
        outputAudioFormat: 'pcm16',
        inputAudioTranscription: {
          model: 'whisper-1'
        },
        turnDetection: {
          type: 'server_vad',
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 500
        }
      }
    });

    // Store session
    this.sessions.set(sessionId, session);

    // Setup event handlers
    this.setupEventHandlers(session, sessionId);

    // Connect to OpenAI Realtime API
    await session.connect(process.env.OPENAI_API_KEY!);

    return session;
  }

  /**
   * Setup event handlers for session
   */
  private setupEventHandlers(session: RealtimeSession, sessionId: string) {
    session.on('conversation.item.created', (event) => {
      console.log(`[${sessionId}] New conversation item:`, event.item.type);
    });

    session.on('response.audio.delta', (event) => {
      console.log(`[${sessionId}] Audio delta received:`, event.delta.length, 'bytes');
    });

    session.on('response.audio.done', (event) => {
      console.log(`[${sessionId}] Audio response complete`);
    });

    session.on('conversation.item.input_audio_transcription.completed', (event) => {
      console.log(`[${sessionId}] User said:`, event.transcript);
    });

    session.on('error', (event) => {
      console.error(`[${sessionId}] Error:`, event.error);
    });
  }

  /**
   * Get existing session
   */
  getSession(sessionId: string): RealtimeSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Close and cleanup session
   */
  async closeSession(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (session) {
      await session.disconnect();
      this.sessions.delete(sessionId);
    }
  }

  /**
   * Send audio chunk to session
   */
  async sendAudio(sessionId: string, audioChunk: Buffer) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    await session.sendAudio(audioChunk);
  }
}
```

**Files Created**:
- `backend/src/core/services/RealtimeVoiceService.ts`

---

### STEP 3: Create WebRTC Voice Gateway (Backend)

#### File: `backend/src/api/websocket/RealtimeVoiceGateway.ts`

**Purpose**: Handle WebRTC signaling and route audio streams

**Key Responsibilities**:
- Accept WebRTC offers from clients
- Generate WebRTC answers
- Exchange ICE candidates
- Route audio to RealtimeVoiceService
- Emit conversation events

**Implementation**:

```typescript
import { Server, Socket } from 'socket.io';
import { RealtimeVoiceService } from '../../core/services/RealtimeVoiceService';

export class RealtimeVoiceGateway {
  private voiceService: RealtimeVoiceService;
  private io: Server;

  constructor(io: Server) {
    this.io = io;
    this.voiceService = new RealtimeVoiceService();
    this.setupHandlers();
  }

  private setupHandlers() {
    this.io.of('/voice').on('connection', (socket: Socket) => {
      console.log('Voice client connected:', socket.id);

      socket.on('start_voice_session', async (data) => {
        await this.handleStartSession(socket, data);
      });

      socket.on('webrtc_offer', async (data) => {
        await this.handleWebRTCOffer(socket, data);
      });

      socket.on('webrtc_ice_candidate', async (data) => {
        await this.handleICECandidate(socket, data);
      });

      socket.on('audio_chunk', async (data) => {
        await this.handleAudioChunk(socket, data);
      });

      socket.on('end_voice_session', async (data) => {
        await this.handleEndSession(socket, data);
      });

      socket.on('disconnect', () => {
        console.log('Voice client disconnected:', socket.id);
      });
    });
  }

  private async handleStartSession(socket: Socket, data: any) {
    const { sessionId, employeeId } = data;

    try {
      const realtimeSession = await this.voiceService.createSession(sessionId, employeeId);

      // Setup audio output handler
      realtimeSession.on('response.audio.delta', (event) => {
        socket.emit('audio_response', {
          sessionId,
          audioChunk: event.delta
        });
      });

      // Setup transcription handler
      realtimeSession.on('conversation.item.input_audio_transcription.completed', (event) => {
        socket.emit('user_transcript', {
          sessionId,
          transcript: event.transcript
        });
      });

      socket.emit('session_started', {
        success: true,
        sessionId
      });
    } catch (error: any) {
      socket.emit('session_error', {
        error: error.message
      });
    }
  }

  private async handleWebRTCOffer(socket: Socket, data: any) {
    // WebRTC signaling - for future enhancement
    // Current implementation uses WebSocket for audio
    console.log('WebRTC offer received (not implemented yet)');
  }

  private async handleICECandidate(socket: Socket, data: any) {
    // ICE candidate handling - for future enhancement
    console.log('ICE candidate received (not implemented yet)');
  }

  private async handleAudioChunk(socket: Socket, data: any) {
    const { sessionId, audioChunk } = data;

    try {
      // Convert base64 to buffer
      const buffer = Buffer.from(audioChunk, 'base64');

      // Send to Realtime API
      await this.voiceService.sendAudio(sessionId, buffer);
    } catch (error: any) {
      console.error('Error processing audio:', error);
      socket.emit('audio_error', { error: error.message });
    }
  }

  private async handleEndSession(socket: Socket, data: any) {
    const { sessionId } = data;

    try {
      await this.voiceService.closeSession(sessionId);
      socket.emit('session_ended', { sessionId });
    } catch (error: any) {
      socket.emit('session_error', { error: error.message });
    }
  }
}
```

**Files Created**:
- `backend/src/api/websocket/RealtimeVoiceGateway.ts`

---

### STEP 4: Create Frontend Voice Component

#### File: `frontend/src/components/orientation/RealtimeVoiceChat.tsx`

**Purpose**: Real-time voice chat UI component

**Implementation**:

```typescript
'use client';

import { useState, useEffect, useRef } from 'react';
import { useRealtimeVoice } from '@/hooks/useRealtimeVoice';

interface RealtimeVoiceChatProps {
  sessionId: string;
  employeeId: string;
  onTranscript?: (text: string) => void;
}

export default function RealtimeVoiceChat({
  sessionId,
  employeeId,
  onTranscript
}: RealtimeVoiceChatProps) {
  const {
    isConnected,
    isRecording,
    isSpeaking,
    error,
    startSession,
    endSession,
    userTranscript,
    connectionState
  } = useRealtimeVoice(sessionId, employeeId);

  const [audioLevel, setAudioLevel] = useState(0);

  useEffect(() => {
    // Auto-start session on mount
    startSession();

    return () => {
      endSession();
    };
  }, []);

  useEffect(() => {
    if (userTranscript && onTranscript) {
      onTranscript(userTranscript);
    }
  }, [userTranscript, onTranscript]);

  const getStatusText = () => {
    if (!isConnected) return 'Connecting...';
    if (isSpeaking) return 'Assistant is speaking...';
    if (isRecording) return 'Listening to you...';
    return 'Ready - Start talking';
  };

  const getStatusColor = () => {
    if (!isConnected) return 'bg-yellow-500';
    if (isSpeaking) return 'bg-green-500';
    if (isRecording) return 'bg-blue-500 animate-pulse';
    return 'bg-gray-400';
  };

  return (
    <div className="fixed bottom-4 right-4 bg-white rounded-lg shadow-lg p-4 max-w-sm z-50">
      {/* Status Indicator */}
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-4 h-4 rounded-full ${getStatusColor()}`} />
        <div className="flex-1">
          <p className="text-sm font-medium text-gray-900">
            {getStatusText()}
          </p>
          {error && (
            <p className="text-xs text-red-600 mt-1">{error}</p>
          )}
        </div>
      </div>

      {/* Waveform Visualization */}
      {(isRecording || isSpeaking) && (
        <div className="flex items-center justify-center gap-1 h-16 mb-3">
          {[...Array(20)].map((_, i) => (
            <div
              key={i}
              className={`w-1 rounded-full transition-all ${
                isSpeaking ? 'bg-green-500' : 'bg-blue-500'
              }`}
              style={{
                height: `${Math.random() * 60 + 20}%`,
                opacity: isRecording || isSpeaking ? 1 : 0.3
              }}
            />
          ))}
        </div>
      )}

      {/* Transcript */}
      {userTranscript && (
        <div className="mt-3 p-2 bg-blue-50 rounded text-xs text-blue-700">
          <strong>You said:</strong> "{userTranscript}"
        </div>
      )}

      {/* Connection State */}
      <div className="mt-3 text-xs text-gray-500 text-center">
        {connectionState}
      </div>
    </div>
  );
}
```

**Files Created**:
- `frontend/src/components/orientation/RealtimeVoiceChat.tsx`

---

### STEP 5: Create Voice Hook

#### File: `frontend/src/hooks/useRealtimeVoice.ts`

**Purpose**: Reusable hook for voice interactions

**Implementation**:

```typescript
import { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

export function useRealtimeVoice(sessionId: string, employeeId: string) {
  const [isConnected, setIsConnected] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userTranscript, setUserTranscript] = useState('');
  const [connectionState, setConnectionState] = useState('Disconnected');

  const socketRef = useRef<Socket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  const startSession = async () => {
    try {
      // Connect to voice WebSocket
      const socket = io(`${process.env.NEXT_PUBLIC_API_URL}/voice`);
      socketRef.current = socket;

      socket.on('connect', () => {
        setConnectionState('Connected');
        setIsConnected(true);

        // Start voice session
        socket.emit('start_voice_session', { sessionId, employeeId });
      });

      socket.on('session_started', async () => {
        setConnectionState('Session started');
        await startMicrophoneCapture();
      });

      socket.on('audio_response', (data) => {
        playAudioChunk(data.audioChunk);
        setIsSpeaking(true);
      });

      socket.on('user_transcript', (data) => {
        setUserTranscript(data.transcript);
        setIsRecording(false);
      });

      socket.on('session_error', (data) => {
        setError(data.error);
      });

      socket.on('disconnect', () => {
        setIsConnected(false);
        setConnectionState('Disconnected');
      });

    } catch (err: any) {
      setError(err.message);
    }
  };

  const startMicrophoneCapture = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 24000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true
        }
      });

      mediaStreamRef.current = stream;

      // Create audio context for processing
      const audioContext = new AudioContext({ sampleRate: 24000 });
      audioContextRef.current = audioContext;

      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (e) => {
        if (!socketRef.current) return;

        const inputData = e.inputBuffer.getChannelData(0);

        // Convert Float32Array to PCM16
        const pcm16 = float32ToPCM16(inputData);

        // Send to backend
        socketRef.current.emit('audio_chunk', {
          sessionId,
          audioChunk: Buffer.from(pcm16.buffer).toString('base64')
        });

        setIsRecording(true);
      };

      source.connect(processor);
      processor.connect(audioContext.destination);

      setConnectionState('Microphone active');

    } catch (err: any) {
      setError(`Microphone error: ${err.message}`);
    }
  };

  const playAudioChunk = (chunk: string) => {
    // Create audio element if needed
    if (!audioElementRef.current) {
      audioElementRef.current = new Audio();
      audioElementRef.current.onended = () => setIsSpeaking(false);
    }

    // Convert base64 to blob and play
    const buffer = Uint8Array.from(atob(chunk), c => c.charCodeAt(0));
    const blob = new Blob([buffer], { type: 'audio/pcm' });
    const url = URL.createObjectURL(blob);

    audioElementRef.current.src = url;
    audioElementRef.current.play();
  };

  const endSession = () => {
    if (socketRef.current) {
      socketRef.current.emit('end_voice_session', { sessionId });
      socketRef.current.disconnect();
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
  };

  return {
    isConnected,
    isRecording,
    isSpeaking,
    error,
    userTranscript,
    connectionState,
    startSession,
    endSession
  };
}

// Helper: Convert Float32 audio to PCM16
function float32ToPCM16(float32Array: Float32Array): Int16Array {
  const pcm16 = new Int16Array(float32Array.length);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return pcm16;
}
```

**Files Created**:
- `frontend/src/hooks/useRealtimeVoice.ts`

---

### STEP 6: Update App Integration

#### File: `backend/src/app.ts`

**Add voice gateway initialization**:

```typescript
import { RealtimeVoiceGateway } from './api/websocket/RealtimeVoiceGateway';

// After creating io server
const voiceGateway = new RealtimeVoiceGateway(io);
```

#### File: `frontend/src/app/orientation/[sessionId]/page.tsx`

**Replace VoiceActivation with RealtimeVoiceChat**:

```typescript
import RealtimeVoiceChat from '@/components/orientation/RealtimeVoiceChat';

// In component JSX
<RealtimeVoiceChat
  sessionId={sessionId}
  employeeId="demo-employee"
  onTranscript={(text) => {
    addToTranscript({ type: 'question', message: `❓ ${text}` });
  }}
/>
```

---

## Testing & Validation

### Test Plan

1. **Connection Test**
   - Load orientation page
   - Verify WebSocket connection
   - Check voice session creation
   - Confirm microphone access

2. **Audio Streaming Test**
   - Speak into microphone
   - Verify audio chunks sent to backend
   - Confirm audio reaches OpenAI Realtime API
   - Check audio response playback

3. **Conversation Test**
   - Ask: "What is the leave policy?"
   - Verify RAG search tool is called
   - Confirm natural response
   - Measure latency (<2s target)

4. **Interruption Test**
   - Start asking a question
   - Interrupt mid-response
   - Verify agent stops and listens

5. **Multi-turn Test**
   - Ask follow-up questions
   - Verify context is maintained
   - Check conversation history

### Success Criteria

- ✅ Latency < 2 seconds (end-to-end)
- ✅ Audio quality clear and natural
- ✅ Interruption works seamlessly
- ✅ RAG tool calls work correctly
- ✅ No voice recognition restart loops
- ✅ Works in Chrome, Safari, Firefox
- ✅ Mobile browser support

---

## Rollback Plan

### If Issues Occur

1. **Keep old components** (don't delete VoiceActivation.tsx)
2. **Feature flag**: Add toggle to switch between old/new
3. **Gradual rollout**: Test with limited users first
4. **Monitoring**: Track errors and latency

### Rollback Steps

```typescript
// Add to orientation page
const USE_REALTIME_VOICE = process.env.NEXT_PUBLIC_USE_REALTIME === 'true';

return (
  <>
    {USE_REALTIME_VOICE ? (
      <RealtimeVoiceChat {...props} />
    ) : (
      <VoiceActivation {...props} />
    )}
  </>
);
```

---

## Timeline & Effort

| Phase | Duration | Complexity |
|-------|----------|------------|
| Phase 1: Dependencies | 30 min | Low |
| Phase 2: Backend Service | 2 hours | High |
| Phase 3: WebRTC Gateway | 2 hours | High |
| Phase 4: Tool Integration | 1 hour | Medium |
| Phase 5: Frontend Component | 2 hours | High |
| Phase 6: State Hook | 1 hour | Medium |
| Phase 7: Integration & Test | 2 hours | Medium |
| Phase 8: Optimization | 1 hour | Low |
| **Total** | **~12 hours** | - |

---

## Next Steps

1. ✅ Review and approve this plan
2. Start with Phase 1 (Dependencies)
3. Proceed sequentially through phases
4. Test after each phase
5. Deploy to production

---

## References

- [OpenAI Realtime API Docs](https://openai.github.io/openai-agents-js/guides/voice-agents/)
- [WebRTC API](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API)
- [OpenAI Agents SDK](https://github.com/openai/openai-agents-js)

---

**Document Version**: 1.0
**Last Updated**: 2025-12-10
**Author**: Claude (AI Assistant)
**Status**: Ready for Implementation
