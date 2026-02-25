'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  EconomyAudioManager,
  AvatarDisplay,
  SlideViewer,
  TranscriptDisplay,
  type AvatarState,
  type ConnectionStatus,
  type AgentStatus,
  type TranscriptEntry,
} from './components';

// WebSocket URL - using the economy orientation endpoint
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws/economy-orientation-voice';

interface EconomyOrientationVoiceAgentProps {
  employeeId?: string;
  employeeName?: string;
  onComplete?: () => void;
  onError?: (error: string) => void;
}

interface SessionState {
  sectionId: string;
  sectionTitle: string;
  slideUrl: string;
  mediaType: string;
  sectionNumber: number;
  totalSections: number;
  progress: number;
}

/**
 * Economy Orientation Voice Agent Component
 * Same design as Pari but using cheaper APIs (Whisper + TTS + GPT-4o-mini)
 * Cost: ~$0.20-0.50 per session vs $4-5 for Realtime API
 */
export function EconomyOrientationVoiceAgent({
  employeeId = 'guest',
  employeeName = 'there',
  onComplete,
  onError,
}: EconomyOrientationVoiceAgentProps) {
  // Connection state
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [agentStatus, setAgentStatus] = useState<AgentStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Session state
  const [sessionState, setSessionState] = useState<SessionState>({
    sectionId: '',
    sectionTitle: 'Getting Ready...',
    slideUrl: '',
    mediaType: 'image',
    sectionNumber: 0,
    totalSections: 5,
    progress: 0,
  });

  // Avatar state
  const [avatarState, setAvatarState] = useState<AvatarState>('idle');
  const [amplitude, setAmplitude] = useState(0);

  // Transcript
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const transcriptIdRef = useRef(0);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);

  // Refs
  const wsRef = useRef<WebSocket | null>(null);
  const audioManagerRef = useRef<EconomyAudioManager | null>(null);
  const isConnectedRef = useRef(false);
  const pendingCompletionRef = useRef(false);

  /**
   * Add transcript entry
   */
  const addTranscript = useCallback(
    (role: 'user' | 'assistant', text: string, isPartial = false) => {
      if (!text.trim()) return;

      setTranscripts((prev) => {
        // Check if we should update the last entry
        if (isPartial && prev.length > 0) {
          const last = prev[prev.length - 1];
          if (last.role === role && last.isPartial) {
            return [
              ...prev.slice(0, -1),
              { ...last, text, isPartial },
            ];
          }
        }

        // Add new entry
        return [
          ...prev,
          {
            id: `${role}-${++transcriptIdRef.current}`,
            role,
            text,
            timestamp: new Date(),
            isPartial,
          },
        ];
      });
    },
    []
  );

  /**
   * Handle WebSocket messages
   */
  const handleMessage = useCallback(
    (event: MessageEvent) => {
      try {
        if (typeof event.data !== 'string') return;

        const data = JSON.parse(event.data);
        const payload = data.payload || data;
        const messageType = data.type;

        console.log('📨 WS Message:', messageType);

        switch (messageType) {
          case 'session_ready':
            setConnectionStatus('connected');
            setAgentStatus('idle');
            console.log('💰 Economy mode pricing:', payload.pricing);
            break;

          case 'orientation_started':
            setAgentStatus('speaking');
            setAvatarState('speaking');
            break;

          case 'section_changed':
            const newSectionNumber = payload.sectionNumber || data.sectionNumber;
            const newTitle = payload.title || data.title;
            console.log(`📺 SLIDE CHANGE: Section ${newSectionNumber} - "${newTitle}"`);
            setSessionState({
              sectionId: payload.sectionId || data.sectionId,
              sectionTitle: newTitle,
              slideUrl: payload.slideUrl || data.slideUrl || '',
              mediaType: payload.mediaType || data.mediaType || 'image',
              sectionNumber: newSectionNumber,
              totalSections: payload.totalSections || data.totalSections,
              progress: payload.progress || data.progress,
            });
            break;

          case 'processing_started':
            setAgentStatus('thinking');
            setAvatarState('thinking');
            break;

          case 'processing_ended':
            if (!pendingCompletionRef.current) {
              setAgentStatus('idle');
              setAvatarState('idle');
            }
            break;

          case 'speaking_started':
            setAgentStatus('speaking');
            setAvatarState('speaking');
            break;

          case 'user_transcript':
            addTranscript('user', payload.transcript || data.transcript, false);
            break;

          case 'assistant_response':
            addTranscript('assistant', payload.text || data.text, false);
            break;

          case 'audio_response':
            // Queue MP3 audio for playback
            audioManagerRef.current?.queueAudio(payload.audio || data.audio);
            setAgentStatus('speaking');
            setAvatarState('speaking');
            break;

          case 'all_sections_complete':
            setSessionState((prev) => ({
              ...prev,
              progress: 100,
            }));
            break;

          case 'orientation_completed':
            pendingCompletionRef.current = true;
            setSessionState((prev) => ({
              ...prev,
              progress: 100,
              sectionTitle: 'Orientation Complete!',
            }));
            break;

          case 'session_ended':
            setConnectionStatus('disconnected');
            break;

          case 'error':
            const errorMsg = payload.message || data.message || payload.error || data.error;
            const errorType = payload.errorType || data.errorType;
            if (errorMsg && errorMsg !== 'Invalid message format') {
              console.error('❌ Backend error:', errorMsg, 'Type:', errorType);
              setErrorMessage(errorMsg);
              setAgentStatus('idle');
              setAvatarState('idle');
              // For quota errors, set connection to error state
              if (errorType === 'quota_exceeded') {
                setConnectionStatus('error');
              }
              if (onError) {
                onError(errorMsg);
              }
            }
            break;

          default:
            console.log('Unknown message type:', messageType);
        }
      } catch (error) {
        console.debug('Message parse skipped:', error);
      }
    },
    [addTranscript, onError]
  );

  /**
   * Send audio blob to backend for processing
   */
  const sendAudioBlob = useCallback(async (audioBlob: Blob) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    // Convert blob to base64
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = (reader.result as string).split(',')[1];
      wsRef.current?.send(
        JSON.stringify({
          type: 'audio_chunk',
          payload: { audio: base64 },
        })
      );
      // Tell backend to process the audio
      wsRef.current?.send(
        JSON.stringify({
          type: 'stop_recording',
          payload: {},
        })
      );
    };
    reader.readAsDataURL(audioBlob);
  }, []);

  /**
   * Connect to WebSocket
   */
  const connect = useCallback(async () => {
    console.log('🚀 Connect called, isConnected:', isConnectedRef.current);
    if (isConnectedRef.current) return;

    setConnectionStatus('connecting');
    setErrorMessage(null);

    try {
      console.log('🎤 Initializing audio manager...');
      // Initialize audio manager
      const audioManager = new EconomyAudioManager({
        onStateChange: (state) => {
          console.log('🎤 Audio state:', state);
          if (state === 'recording') {
            setIsRecording(true);
            setAgentStatus('listening');
            setAvatarState('listening');
          } else {
            setIsRecording(false);
          }
        },
        onRecordingComplete: (audioBlob) => {
          console.log('🎤 Recording complete, size:', audioBlob.size);
          sendAudioBlob(audioBlob);
        },
        onAmplitude: (amp) => {
          setAmplitude(amp);
        },
        onError: (error) => {
          setErrorMessage(error);
        },
        onPlaybackComplete: () => {
          if (pendingCompletionRef.current) {
            pendingCompletionRef.current = false;
            console.log('🎉 Audio playback complete, triggering orientation completion');
            if (onComplete) {
              onComplete();
            }
          }
        },
      });

      const initialized = await audioManager.initialize();
      console.log('🎤 Audio manager initialized:', initialized);
      if (!initialized) {
        setErrorMessage('Failed to initialize audio');
        setConnectionStatus('error');
        return;
      }

      audioManagerRef.current = audioManager;

      // Connect WebSocket
      console.log('🔌 Connecting to WebSocket:', WS_URL);
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('✅ WebSocket connected to Economy Pari');
        isConnectedRef.current = true;

        // Start the orientation session
        const startMsg = {
          type: 'start_orientation_session',
          payload: {
            employeeId,
            employeeName,
          },
        };
        console.log('📤 Sending start message:', startMsg);
        ws.send(JSON.stringify(startMsg));
      };

      ws.onmessage = handleMessage;

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        setErrorMessage('Connection error');
        setConnectionStatus('error');
      };

      ws.onclose = () => {
        console.log('WebSocket closed');
        isConnectedRef.current = false;
        setConnectionStatus('disconnected');
      };
    } catch (error) {
      console.error('Connection error:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Connection failed');
      setConnectionStatus('error');
    }
  }, [employeeId, employeeName, handleMessage, sendAudioBlob, onComplete]);

  /**
   * Disconnect from WebSocket
   */
  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'end_session',
          payload: {},
        })
      );
      wsRef.current.close();
      wsRef.current = null;
    }

    if (audioManagerRef.current) {
      audioManagerRef.current.destroy();
      audioManagerRef.current = null;
    }

    isConnectedRef.current = false;
    setConnectionStatus('disconnected');
  }, []);

  /**
   * Toggle recording (push-to-talk style)
   */
  const toggleRecording = useCallback(() => {
    if (!audioManagerRef.current) return;

    if (isRecording) {
      audioManagerRef.current.stopRecording();
    } else {
      // Stop any playback and start recording
      audioManagerRef.current.stopPlayback();
      audioManagerRef.current.startRecording();
    }
  }, [isRecording]);

  /**
   * Send text message
   */
  const sendTextMessage = useCallback((text: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'text_message',
          payload: { text },
        })
      );
      addTranscript('user', text, false);
    }
  }, [addTranscript]);

  /**
   * Request next section
   */
  const requestNextSection = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'next_section',
          payload: {},
        })
      );
    }
  }, []);

  /**
   * Cleanup on unmount
   */
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-slate-900 via-emerald-900 to-slate-900 rounded-xl shadow-2xl overflow-hidden relative">
      {/* Economy Mode Badge */}
      <div className="absolute top-3 right-3 z-10">
        <span className="px-2 py-1 bg-emerald-500/20 text-emerald-300 text-xs font-medium rounded-full border border-emerald-500/30">
          💰 Economy Mode
        </span>
      </div>

      {/* Error Message Display */}
      {errorMessage && (
        <div className="absolute top-12 left-4 right-4 z-20 bg-red-500/90 text-white px-4 py-3 rounded-lg shadow-lg">
          <div className="flex items-start gap-3">
            <svg className="w-5 h-5 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div className="flex-1">
              <p className="font-medium text-sm">{errorMessage}</p>
              {errorMessage.includes('quota') && (
                <p className="text-xs mt-1 text-red-100">
                  Visit <a href="https://platform.openai.com/account/billing" target="_blank" rel="noopener noreferrer" className="underline">OpenAI Billing</a> to add credits.
                </p>
              )}
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-white/80 hover:text-white"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Minimal Progress Bar at Top */}
      <div className="px-4 py-2">
        <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-500"
            style={{ width: `${sessionState.progress}%` }}
          />
        </div>
      </div>

      {/* Main Content - Two Column Layout */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 p-3 min-h-0 overflow-hidden">
        {/* Left Panel - Large Slide/Presentation Area */}
        <div className="flex-[3] flex flex-col min-h-0">
          <div className="flex-1 bg-white/5 backdrop-blur-sm rounded-xl overflow-hidden">
            <SlideViewer
              key={`section-${sessionState.sectionNumber}-${sessionState.sectionId}`}
              slideUrl={sessionState.slideUrl}
              mediaType={sessionState.mediaType}
              title={sessionState.sectionTitle}
              sectionNumber={sessionState.sectionNumber}
              totalSections={sessionState.totalSections}
            />
          </div>
        </div>

        {/* Right Panel - Avatar + Conversation + Controls */}
        <div className="flex-1 flex flex-col gap-3 min-h-0 lg:max-w-xs">
          {/* Avatar Section */}
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 flex flex-col items-center justify-center">
            <AvatarDisplay
              state={avatarState}
              amplitude={amplitude}
              name="Pari"
              size="medium"
            />
            {/* Voice Status */}
            {connectionStatus === 'connected' && (
              <div className="mt-2 flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${
                  agentStatus === 'speaking' ? 'bg-emerald-500 animate-pulse' :
                  agentStatus === 'listening' ? 'bg-green-500 animate-pulse' :
                  agentStatus === 'thinking' ? 'bg-yellow-500 animate-pulse' :
                  'bg-teal-400'
                }`} />
                <span className="text-xs text-emerald-200">
                  {agentStatus === 'speaking' ? 'Speaking...' :
                   agentStatus === 'listening' ? 'Listening...' :
                   agentStatus === 'thinking' ? 'Thinking...' :
                   'Ready'}
                </span>
              </div>
            )}
          </div>

          {/* Conversation Section */}
          <div className="flex-1 bg-white/10 backdrop-blur-sm rounded-xl p-3 min-h-[120px] overflow-hidden flex flex-col">
            <h3 className="text-xs font-medium text-emerald-200 mb-2 flex items-center gap-1">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
              Conversation
            </h3>
            <div className="flex-1 overflow-hidden">
              <TranscriptDisplay entries={transcripts} maxHeight="100%" />
            </div>
          </div>

          {/* Control Buttons */}
          <div className="flex flex-col gap-2">
            {connectionStatus === 'disconnected' ? (
              <button
                onClick={connect}
                className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-full text-sm font-medium hover:opacity-90 transition-all shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Start (Economy Mode)
              </button>
            ) : connectionStatus === 'connecting' ? (
              <div className="flex items-center justify-center gap-2 text-emerald-200 text-sm py-2">
                <div className="w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                Connecting...
              </div>
            ) : (
              <div className="flex gap-2">
                {/* Push-to-Talk Button */}
                <button
                  onMouseDown={toggleRecording}
                  onMouseUp={() => isRecording && audioManagerRef.current?.stopRecording()}
                  onMouseLeave={() => isRecording && audioManagerRef.current?.stopRecording()}
                  onTouchStart={toggleRecording}
                  onTouchEnd={() => isRecording && audioManagerRef.current?.stopRecording()}
                  className={`flex-1 px-3 py-2 rounded-full text-sm font-medium transition-all flex items-center justify-center gap-1 ${
                    isRecording
                      ? 'bg-red-500 text-white animate-pulse'
                      : 'bg-emerald-500/80 text-white hover:bg-emerald-500'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                  {isRecording ? 'Release to Send' : 'Hold to Talk'}
                </button>

                {/* End Button */}
                <button
                  onClick={disconnect}
                  className="px-3 py-2 bg-red-500/80 text-white rounded-full text-sm font-medium hover:bg-red-500 transition-all"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                  </svg>
                </button>
              </div>
            )}

            {/* Next Section Button (when connected) */}
            {connectionStatus === 'connected' && sessionState.sectionNumber > 0 && (
              <button
                onClick={requestNextSection}
                disabled={agentStatus === 'speaking' || agentStatus === 'thinking'}
                className="px-3 py-1.5 bg-white/10 text-emerald-200 rounded-full text-xs hover:bg-white/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 9l3 3m0 0l-3 3m3-3H8m13 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Next Section
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Cost Info Footer */}
      <div className="px-4 py-2 text-center">
        <span className="text-xs text-emerald-300/60">
          Economy Mode: ~$0.20-0.50 per session (10x cheaper than Realtime API)
        </span>
      </div>
    </div>
  );
}
