'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Real-time Voice Agent using OpenAI Realtime API
 * Features:
 * - Sub-second latency
 * - Bidirectional audio streaming via WebSocket
 * - Server-side Voice Activity Detection (VAD)
 * - Autonomous agent responses
 */

// Derive WebSocket URL from API URL
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws/voice';

console.log('🔌 WebSocket URL configured:', WS_URL);

interface ConversationMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

interface RealtimeVoiceAgentProps {
  onBack: () => void;
}

export default function RealtimeVoiceAgent({ onBack }: RealtimeVoiceAgentProps) {
  // Connection state
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Voice state
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Transcript state
  const [conversation, setConversation] = useState<ConversationMessage[]>([]);
  const [currentUserTranscript, setCurrentUserTranscript] = useState('');
  const [currentAssistantTranscript, setCurrentAssistantTranscript] = useState('');

  // Text input for fallback
  const [textInput, setTextInput] = useState('');

  // Refs
  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const playbackQueueRef = useRef<Float32Array[]>([]);
  const isPlayingRef = useRef(false);
  const conversationEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll conversation
  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation, currentAssistantTranscript]);

  // Add message to conversation
  const addMessage = useCallback((role: 'user' | 'assistant' | 'system', content: string) => {
    setConversation(prev => [...prev, { role, content, timestamp: new Date() }]);
  }, []);

  // Convert Float32 to Int16 for PCM16 format
  const floatTo16BitPCM = (float32Array: Float32Array): Int16Array => {
    const int16Array = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return int16Array;
  };

  // Convert Int16 PCM to Float32 for playback
  const int16ToFloat32 = (int16Array: Int16Array): Float32Array => {
    const float32Array = new Float32Array(int16Array.length);
    for (let i = 0; i < int16Array.length; i++) {
      float32Array[i] = int16Array[i] / (int16Array[i] < 0 ? 0x8000 : 0x7FFF);
    }
    return float32Array;
  };

  // Base64 encode Int16Array
  const encodeAudioToBase64 = (int16Array: Int16Array): string => {
    const uint8Array = new Uint8Array(int16Array.buffer);
    let binary = '';
    for (let i = 0; i < uint8Array.length; i++) {
      binary += String.fromCharCode(uint8Array[i]);
    }
    return btoa(binary);
  };

  // Decode base64 audio to Int16Array
  const decodeBase64Audio = (base64: string): Int16Array => {
    const binary = atob(base64);
    const uint8Array = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      uint8Array[i] = binary.charCodeAt(i);
    }
    return new Int16Array(uint8Array.buffer);
  };

  // Play audio chunk
  const playAudioChunk = useCallback((base64Audio: string) => {
    if (!audioContextRef.current) return;

    try {
      const int16Data = decodeBase64Audio(base64Audio);
      const float32Data = int16ToFloat32(int16Data);
      playbackQueueRef.current.push(float32Data);

      if (!isPlayingRef.current) {
        playNextChunk();
      }
    } catch (err) {
      console.error('Error playing audio:', err);
    }
  }, []);

  // Play next chunk from queue
  const playNextChunk = useCallback(() => {
    if (!audioContextRef.current || playbackQueueRef.current.length === 0) {
      isPlayingRef.current = false;
      setIsSpeaking(false);
      return;
    }

    isPlayingRef.current = true;
    setIsSpeaking(true);

    const chunk = playbackQueueRef.current.shift()!;
    const buffer = audioContextRef.current.createBuffer(1, chunk.length, 24000);
    buffer.getChannelData(0).set(chunk);

    const source = audioContextRef.current.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContextRef.current.destination);
    source.onended = playNextChunk;
    source.start();
  }, []);

  // Handle WebSocket messages
  const handleWebSocketMessage = useCallback((event: MessageEvent) => {
    try {
      const data = JSON.parse(event.data);
      console.log('WS Message:', data.type);

      switch (data.type) {
        case 'session_starting':
          setSessionId(data.payload?.sessionId);
          addMessage('system', 'Connecting to voice service...');
          break;

        case 'session_ready':
          setIsConnected(true);
          setIsConnecting(false);
          addMessage('system', data.message || 'Voice session ready!');
          break;

        case 'speech_started':
          setIsListening(true);
          setCurrentUserTranscript('');
          break;

        case 'speech_stopped':
          setIsListening(false);
          setIsProcessing(true);
          break;

        case 'user_transcript':
          setCurrentUserTranscript('');
          if (data.transcript) {
            addMessage('user', data.transcript);
          }
          setIsProcessing(false);
          break;

        case 'audio_delta':
          if (data.audio) {
            playAudioChunk(data.audio);
          }
          break;

        case 'transcript_delta':
          if (data.text) {
            setCurrentAssistantTranscript(prev => prev + data.text);
          }
          break;

        case 'assistant_transcript':
          setCurrentAssistantTranscript('');
          if (data.transcript) {
            addMessage('assistant', data.transcript);
          }
          break;

        case 'error':
          console.error('Voice service error:', data.message || data.error);
          setError(data.message || data.error || 'An error occurred');
          break;

        case 'session_ended':
        case 'session_closed':
          setIsConnected(false);
          setSessionId(null);
          addMessage('system', 'Voice session ended');
          break;
      }
    } catch (err) {
      console.error('Error parsing WebSocket message:', err);
    }
  }, [addMessage, playAudioChunk]);

  // Start microphone capture
  const startMicrophone = useCallback(async () => {
    try {
      // Create audio context
      audioContextRef.current = new AudioContext({ sampleRate: 24000 });

      // Get microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 24000,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });
      mediaStreamRef.current = stream;

      // Create source and processor
      sourceRef.current = audioContextRef.current.createMediaStreamSource(stream);
      processorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);

      processorRef.current.onaudioprocess = (event) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

        const inputData = event.inputBuffer.getChannelData(0);
        const int16Data = floatTo16BitPCM(inputData);
        const base64Audio = encodeAudioToBase64(int16Data);

        // Send audio chunk to backend
        wsRef.current.send(JSON.stringify({
          type: 'audio_chunk',
          payload: { audio: base64Audio }
        }));
      };

      sourceRef.current.connect(processorRef.current);
      processorRef.current.connect(audioContextRef.current.destination);

      console.log('Microphone started');
    } catch (err: any) {
      console.error('Error starting microphone:', err);
      setError('Failed to access microphone: ' + err.message);
    }
  }, []);

  // Stop microphone capture
  const stopMicrophone = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    console.log('Microphone stopped');
  }, []);

  // Connect to WebSocket
  const connect = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    console.log('🔌 Attempting to connect to:', WS_URL);
    setIsConnecting(true);
    setError(null);

    try {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('✅ WebSocket connected to:', WS_URL);
        // Start session
        ws.send(JSON.stringify({
          type: 'start_session',
          payload: { employeeId: 'guest' }
        }));

        // Start microphone
        startMicrophone();
      };

      ws.onmessage = handleWebSocketMessage;

      ws.onerror = (event) => {
        console.error('WebSocket error:', event);
        setError('Connection error');
        setIsConnecting(false);
      };

      ws.onclose = () => {
        console.log('WebSocket closed');
        setIsConnected(false);
        setIsConnecting(false);
        stopMicrophone();
      };

    } catch (err: any) {
      console.error('Connection error:', err);
      setError(err.message || 'Failed to connect');
      setIsConnecting(false);
    }
  }, [handleWebSocketMessage, startMicrophone, stopMicrophone]);

  // Disconnect
  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'end_session' }));
      wsRef.current.close();
      wsRef.current = null;
    }
    stopMicrophone();
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    setIsConnected(false);
    setSessionId(null);
    playbackQueueRef.current = [];
  }, [stopMicrophone]);

  // Send text message (fallback)
  const sendTextMessage = useCallback(() => {
    if (!wsRef.current || !textInput.trim()) return;

    wsRef.current.send(JSON.stringify({
      type: 'text_message',
      payload: { text: textInput.trim() }
    }));

    addMessage('user', textInput.trim());
    setTextInput('');
  }, [textInput, addMessage]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  // Get status display
  const getStatus = () => {
    if (isConnecting) return { text: 'Connecting...', color: 'bg-yellow-500', animate: true };
    if (isSpeaking) return { text: 'Speaking...', color: 'bg-blue-500', animate: true };
    if (isProcessing) return { text: 'Processing...', color: 'bg-purple-500', animate: true };
    if (isListening) return { text: 'Listening...', color: 'bg-green-500', animate: true };
    if (isConnected) return { text: 'Ready', color: 'bg-green-500', animate: false };
    return { text: 'Disconnected', color: 'bg-gray-400', animate: false };
  };

  const status = getStatus();

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-indigo-900 to-blue-900 p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 mb-6 border border-white/20">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <button
                onClick={onBack}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition text-white"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <div>
                <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                  <span className="text-3xl">🎙️</span>
                  Real-time Voice Agent
                </h1>
                <p className="text-indigo-200 text-sm">OpenAI Realtime API - Sub-second latency</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full ${status.color} ${status.animate ? 'animate-pulse' : ''}`}></div>
              <span className="text-white font-medium">{status.text}</span>
            </div>
          </div>

          {/* Connection Controls */}
          <div className="flex gap-3">
            {!isConnected ? (
              <button
                onClick={connect}
                disabled={isConnecting}
                className="flex-1 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white py-3 px-6 rounded-lg font-semibold transition flex items-center justify-center gap-2"
              >
                {isConnecting ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Connecting...
                  </>
                ) : (
                  <>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                    Start Voice Session
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={disconnect}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white py-3 px-6 rounded-lg font-semibold transition flex items-center justify-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                </svg>
                End Session
              </button>
            )}
          </div>
        </div>

        {/* Error Display */}
        {error && (
          <div className="bg-red-500/20 border border-red-400/30 rounded-xl p-4 mb-6">
            <p className="text-red-200">{error}</p>
            <button
              onClick={() => setError(null)}
              className="text-red-300 hover:text-white text-sm underline mt-2"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Conversation Panel */}
          <div className="lg:col-span-2">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20 h-[500px] flex flex-col">
              <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                Conversation
              </h2>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-2">
                {conversation.length === 0 && !currentAssistantTranscript && (
                  <div className="text-center text-indigo-300 py-8">
                    <p className="text-lg mb-2">No conversation yet</p>
                    <p className="text-sm">Click "Start Voice Session" to begin talking</p>
                  </div>
                )}

                {conversation.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg ${
                      msg.role === 'user'
                        ? 'bg-blue-500/30 border border-blue-400/30 ml-8'
                        : msg.role === 'assistant'
                        ? 'bg-green-500/30 border border-green-400/30 mr-8'
                        : 'bg-white/10 border border-white/10 text-center text-sm'
                    }`}
                  >
                    {msg.role !== 'system' && (
                      <p className={`text-xs font-semibold mb-1 ${
                        msg.role === 'user' ? 'text-blue-300' : 'text-green-300'
                      }`}>
                        {msg.role === 'user' ? 'You' : 'Assistant'}
                      </p>
                    )}
                    <p className="text-white">{msg.content}</p>
                  </div>
                ))}

                {/* Streaming assistant transcript */}
                {currentAssistantTranscript && (
                  <div className="p-3 rounded-lg bg-green-500/30 border border-green-400/30 mr-8">
                    <p className="text-xs font-semibold mb-1 text-green-300">Assistant</p>
                    <p className="text-white">{currentAssistantTranscript}<span className="animate-pulse">▋</span></p>
                  </div>
                )}

                <div ref={conversationEndRef} />
              </div>

              {/* Text Input Fallback */}
              {isConnected && (
                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && sendTextMessage()}
                    placeholder="Type a message (or just speak)..."
                    className="flex-1 bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    onClick={sendTextMessage}
                    disabled={!textInput.trim()}
                    className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg transition"
                  >
                    Send
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Status Panel */}
          <div className="lg:col-span-1 space-y-6">
            {/* Voice Status */}
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
              <h3 className="text-lg font-semibold text-white mb-4">Voice Status</h3>

              <div className="space-y-4">
                {/* Microphone indicator */}
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    isListening ? 'bg-green-500 animate-pulse' : 'bg-white/10'
                  }`}>
                    <svg className={`w-6 h-6 ${isListening ? 'text-white' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-white font-medium">Microphone</p>
                    <p className={`text-sm ${isListening ? 'text-green-400' : 'text-gray-400'}`}>
                      {isListening ? 'Listening...' : isConnected ? 'Ready' : 'Not active'}
                    </p>
                  </div>
                </div>

                {/* Speaker indicator */}
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    isSpeaking ? 'bg-blue-500 animate-pulse' : 'bg-white/10'
                  }`}>
                    <svg className={`w-6 h-6 ${isSpeaking ? 'text-white' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-white font-medium">Speaker</p>
                    <p className={`text-sm ${isSpeaking ? 'text-blue-400' : 'text-gray-400'}`}>
                      {isSpeaking ? 'Speaking...' : 'Silent'}
                    </p>
                  </div>
                </div>

                {/* Processing indicator */}
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    isProcessing ? 'bg-purple-500' : 'bg-white/10'
                  }`}>
                    {isProcessing ? (
                      <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                      </svg>
                    )}
                  </div>
                  <div>
                    <p className="text-white font-medium">AI Processing</p>
                    <p className={`text-sm ${isProcessing ? 'text-purple-400' : 'text-gray-400'}`}>
                      {isProcessing ? 'Thinking...' : 'Idle'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Features */}
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
              <h3 className="text-lg font-semibold text-white mb-4">Features</h3>
              <ul className="space-y-2 text-sm text-indigo-200">
                <li className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Sub-second latency
                </li>
                <li className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Natural conversation flow
                </li>
                <li className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Interruption support
                </li>
                <li className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  HR knowledge base access
                </li>
                <li className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Server-side VAD
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
