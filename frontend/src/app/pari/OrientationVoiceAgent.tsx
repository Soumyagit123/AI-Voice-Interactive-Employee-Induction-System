'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  AudioManager,
  AvatarDisplay,
  SlideViewer,
  TranscriptDisplay,
  type AvatarState,
  type ConnectionStatus,
  type AgentStatus,
  type TranscriptEntry,
} from './components';

// WebSocket URL
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws/orientation-voice';

interface OrientationVoiceAgentProps {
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
 * Main Orientation Voice Agent Component
 * Pari - The HR Orientation Voice Assistant
 */
export function OrientationVoiceAgent({
  employeeId = 'guest',
  employeeName = 'there',
  onComplete,
  onError,
}: OrientationVoiceAgentProps) {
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
  const currentTranscriptRef = useRef<string>('');
  const transcriptIdRef = useRef(0);

  // Refs
  const wsRef = useRef<WebSocket | null>(null);
  const audioManagerRef = useRef<AudioManager | null>(null);
  const isConnectedRef = useRef(false);
  const pendingCompletionRef = useRef(false); // Track if we're waiting for speech to finish before completing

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
        // Skip binary messages
        if (typeof event.data !== 'string') {
          return;
        }

        const data = JSON.parse(event.data);

        // Handle both flat structure and payload wrapper
        const payload = data.payload || data;
        const messageType = data.type;

        console.log('📨 WS Message:', messageType);

        switch (messageType) {
          case 'session_ready':
          case 'session_starting':
            setConnectionStatus('connected');
            setAgentStatus('idle');
            break;

          case 'orientation_started':
            setAgentStatus('speaking');
            setAvatarState('speaking');
            break;

          case 'section_changed':
            // IMPORTANT: This is the ONLY place where slides change
            // Slides stay on current section until Pari explicitly advances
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

          case 'user_speaking':
            setAgentStatus('listening');
            setAvatarState('listening');
            // Stop audio playback when user speaks
            audioManagerRef.current?.stopPlayback();
            break;

          case 'user_stopped':
            setAgentStatus('thinking');
            setAvatarState('thinking');
            break;

          case 'user_transcript':
            addTranscript('user', payload.transcript || data.transcript, false);
            break;

          case 'audio_delta':
            // Queue audio for playback
            audioManagerRef.current?.queueAudio(payload.audio || data.audio);
            setAgentStatus('speaking');
            setAvatarState('speaking');
            break;

          case 'transcript_delta':
            // Update current transcript
            currentTranscriptRef.current += (payload.text || data.text);
            addTranscript('assistant', currentTranscriptRef.current, true);
            break;

          case 'assistant_transcript':
            // Final transcript
            currentTranscriptRef.current = '';
            addTranscript('assistant', payload.transcript || data.transcript, false);
            break;

          case 'response_done':
            // Note: Don't set to idle immediately - wait for audio playback to finish
            // The onPlaybackComplete callback will handle the completion
            // Only set idle if not pending completion (audio still playing)
            if (!pendingCompletionRef.current) {
              setAgentStatus('idle');
              setAvatarState('idle');
            }
            break;

          case 'sources_found':
            console.log('📚 Sources:', payload.sources || data.sources);
            break;

          case 'all_sections_complete':
            setSessionState((prev) => ({
              ...prev,
              progress: 100,
            }));
            break;

          case 'orientation_completed':
            // Don't immediately complete - wait for the closing speech to finish
            // Set a flag so we complete when response_done is received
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
            // Only show error if it's meaningful
            const errorMsg = payload.message || data.message || payload.error || data.error;
            if (errorMsg && errorMsg !== 'Invalid message format') {
              setErrorMessage(errorMsg);
              setAgentStatus('idle');
              if (onError) {
                onError(errorMsg);
              }
            }
            break;

          default:
            // Silently ignore unknown message types
            console.log('Unknown message type:', messageType);
        }
      } catch (error) {
        // Silently ignore parse errors (binary data, etc.)
        console.debug('Message parse skipped:', error);
      }
    },
    [addTranscript, onComplete, onError]
  );

  /**
   * Connect to WebSocket
   */
  const connect = useCallback(async () => {
    if (isConnectedRef.current) return;

    setConnectionStatus('connecting');
    setErrorMessage(null);

    try {
      // Initialize audio manager
      const audioManager = new AudioManager({
        onStateChange: (state) => {
          console.log('🎤 Audio state:', state);
        },
        onAudioChunk: (chunk) => {
          // Send audio to backend
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: 'audio_chunk',
                payload: { audio: chunk },
              })
            );
          }
        },
        onAmplitude: (amp) => {
          setAmplitude(amp);
        },
        onError: (error) => {
          setErrorMessage(error);
        },
        onPlaybackComplete: () => {
          // Check if we were waiting for audio to finish before completing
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
      if (!initialized) {
        setErrorMessage('Failed to initialize audio');
        setConnectionStatus('error');
        return;
      }

      audioManagerRef.current = audioManager;

      // Connect WebSocket
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('✅ WebSocket connected');
        isConnectedRef.current = true;

        // Start the orientation session
        ws.send(
          JSON.stringify({
            type: 'start_orientation_session',
            payload: {
              employeeId,
              employeeName,
            },
          })
        );

        // Start recording
        audioManager.startRecording();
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
        audioManager.stopRecording();
      };
    } catch (error) {
      console.error('Connection error:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Connection failed');
      setConnectionStatus('error');
    }
  }, [employeeId, employeeName, handleMessage]);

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
   * Cleanup on unmount
   */
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 rounded-xl shadow-2xl overflow-hidden relative">
      {/* Error Message Display */}
      {errorMessage && (
        <div className="absolute top-3 left-4 right-4 z-20 bg-red-500/90 text-white px-4 py-3 rounded-lg shadow-lg">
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
            className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500"
            style={{ width: `${sessionState.progress}%` }}
          />
        </div>
      </div>

      {/* Main Content - Two Column Layout */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 p-3 min-h-0 overflow-hidden">
        {/* Left Panel - Large Slide/Presentation Area (Maximum Space) */}
        <div className="flex-[3] flex flex-col min-h-0">
          <div className="flex-1 bg-white/5 backdrop-blur-sm rounded-xl overflow-hidden">
            {/* Key ensures SlideViewer only re-renders when section actually changes */}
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

        {/* Right Panel - Avatar (Top) + Conversation (Bottom) + Button */}
        <div className="flex-1 flex flex-col gap-3 min-h-0 lg:max-w-xs">
          {/* Avatar Section - Top */}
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
                  agentStatus === 'speaking' ? 'bg-pink-500 animate-pulse' :
                  agentStatus === 'listening' ? 'bg-green-500 animate-pulse' :
                  agentStatus === 'thinking' ? 'bg-yellow-500 animate-pulse' :
                  'bg-purple-400'
                }`} />
                <span className="text-xs text-purple-200">
                  {agentStatus === 'speaking' ? 'Speaking...' :
                   agentStatus === 'listening' ? 'Listening...' :
                   agentStatus === 'thinking' ? 'Thinking...' :
                   'Ready'}
                </span>
              </div>
            )}
          </div>

          {/* Conversation Section - Bottom */}
          <div className="flex-1 bg-white/10 backdrop-blur-sm rounded-xl p-3 min-h-[120px] overflow-hidden flex flex-col">
            <h3 className="text-xs font-medium text-purple-200 mb-2 flex items-center gap-1">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
              Conversation
            </h3>
            <div className="flex-1 overflow-hidden">
              <TranscriptDisplay entries={transcripts} maxHeight="100%" />
            </div>
          </div>

          {/* Small Control Button - Below Conversation */}
          <div className="flex justify-center">
            {connectionStatus === 'disconnected' ? (
              <button
                onClick={connect}
                className="px-4 py-2 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-full text-sm font-medium hover:opacity-90 transition-all shadow-lg shadow-purple-500/30 flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Start
              </button>
            ) : connectionStatus === 'connecting' ? (
              <div className="flex items-center gap-2 text-purple-200 text-sm">
                <div className="w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
                Connecting...
              </div>
            ) : (
              <button
                onClick={disconnect}
                className="px-4 py-2 bg-red-500/80 text-white rounded-full text-sm font-medium hover:bg-red-500 transition-all flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                </svg>
                End
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
