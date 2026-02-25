'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Economy Voice Agent - 10x Cheaper than Realtime API
 *
 * Uses regular OpenAI APIs:
 * - Whisper: Speech-to-Text ($0.006/min)
 * - TTS: Text-to-Speech ($0.015/1K chars)
 * - GPT-4o-mini: AI responses ($0.15-0.60/1M tokens)
 *
 * Total cost: ~$0.20-0.50 per session vs ~$4-5 with Realtime API
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws/economy-voice';

console.log('💰 Economy Voice WebSocket URL:', WS_URL);

interface ConversationMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

interface EconomyVoiceAgentProps {
  onBack: () => void;
}

export default function EconomyVoiceAgent({ onBack }: EconomyVoiceAgentProps) {
  // Connection state
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Voice state
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Transcript state
  const [conversation, setConversation] = useState<ConversationMessage[]>([]);

  // Text input fallback
  const [textInput, setTextInput] = useState('');

  // Refs
  const wsRef = useRef<WebSocket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const conversationEndRef = useRef<HTMLDivElement>(null);
  const silenceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Auto-scroll conversation
  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation]);

  // Add message to conversation
  const addMessage = useCallback((role: 'user' | 'assistant' | 'system', content: string) => {
    setConversation(prev => [...prev, { role, content, timestamp: new Date() }]);
  }, []);

  // Handle WebSocket messages
  const handleWebSocketMessage = useCallback((event: MessageEvent) => {
    try {
      const data = JSON.parse(event.data);
      console.log('💰 WS Message:', data.type);

      switch (data.type) {
        case 'session_ready':
          setSessionId(data.sessionId);
          setIsConnected(true);
          setIsConnecting(false);
          addMessage('system', `Connected! (${data.mode} mode - ${data.pricing?.estimated || 'affordable'})`);
          break;

        case 'processing_started':
          setIsProcessing(true);
          break;

        case 'processing_ended':
          setIsProcessing(false);
          break;

        case 'user_transcript':
          if (data.transcript) {
            addMessage('user', data.transcript);
          }
          break;

        case 'assistant_response':
          if (data.text) {
            addMessage('assistant', data.text);
          }
          break;

        case 'audio_response':
          if (data.audio) {
            playAudioResponse(data.audio, data.format || 'mp3');
          }
          break;

        case 'error':
          console.error('Economy voice error:', data.message || data.error);
          setError(data.message || data.error || 'An error occurred');
          setIsProcessing(false);
          break;

        case 'session_ended':
          setIsConnected(false);
          setSessionId(null);
          addMessage('system', 'Session ended');
          break;
      }
    } catch (err) {
      console.error('Error parsing WebSocket message:', err);
    }
  }, [addMessage]);

  // Play audio response
  const playAudioResponse = useCallback((base64Audio: string, format: string) => {
    try {
      setIsSpeaking(true);

      // Create audio from base64
      const audioBlob = new Blob(
        [Uint8Array.from(atob(base64Audio), c => c.charCodeAt(0))],
        { type: `audio/${format}` }
      );
      const audioUrl = URL.createObjectURL(audioBlob);

      // Create and play audio element
      const audio = new Audio(audioUrl);
      audioElementRef.current = audio;

      audio.onended = () => {
        setIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
      };

      audio.onerror = () => {
        setIsSpeaking(false);
        URL.revokeObjectURL(audioUrl);
        console.error('Audio playback error');
      };

      audio.play().catch(err => {
        console.error('Failed to play audio:', err);
        setIsSpeaking(false);
      });

    } catch (err) {
      console.error('Error playing audio:', err);
      setIsSpeaking(false);
    }
  }, []);

  // Start recording
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });
      streamRef.current = stream;

      // Setup audio analysis for silence detection
      audioContextRef.current = new AudioContext();
      const source = audioContextRef.current.createMediaStreamSource(stream);
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      source.connect(analyserRef.current);

      // Create MediaRecorder
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4'
      });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        // Combine chunks and send to server
        const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType });

        if (audioBlob.size > 1000) { // Only send if there's actual audio
          await sendAudioToServer(audioBlob);
        }

        audioChunksRef.current = [];
      };

      mediaRecorder.start(100); // Collect data every 100ms
      setIsRecording(true);

      // Start silence detection
      detectSilence();

    } catch (err: any) {
      console.error('Error starting recording:', err);
      setError('Failed to access microphone: ' + err.message);
    }
  }, []);

  // Detect silence to auto-stop recording
  const detectSilence = useCallback(() => {
    if (!analyserRef.current) return;

    const bufferLength = analyserRef.current.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    let silenceStart: number | null = null;
    const SILENCE_THRESHOLD = 10; // Adjust based on testing
    const SILENCE_DURATION = 1500; // 1.5 seconds of silence to stop

    const checkAudio = () => {
      if (!analyserRef.current || !isRecording) return;

      analyserRef.current.getByteFrequencyData(dataArray);
      const average = dataArray.reduce((a, b) => a + b, 0) / bufferLength;

      if (average < SILENCE_THRESHOLD) {
        if (!silenceStart) {
          silenceStart = Date.now();
        } else if (Date.now() - silenceStart > SILENCE_DURATION) {
          // Silence detected for long enough, stop recording
          stopRecording();
          return;
        }
      } else {
        silenceStart = null;
      }

      requestAnimationFrame(checkAudio);
    };

    checkAudio();
  }, [isRecording]);

  // Stop recording
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    setIsRecording(false);
  }, []);

  // Send audio to server
  const sendAudioToServer = useCallback(async (audioBlob: Blob) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      console.error('WebSocket not connected');
      return;
    }

    try {
      // Convert blob to base64
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];

        // Send audio chunk
        wsRef.current?.send(JSON.stringify({
          type: 'audio_chunk',
          payload: { audio: base64 }
        }));

        // Signal end of recording
        wsRef.current?.send(JSON.stringify({
          type: 'stop_recording'
        }));
      };
      reader.readAsDataURL(audioBlob);

    } catch (err) {
      console.error('Error sending audio:', err);
    }
  }, []);

  // Connect to WebSocket
  const connect = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    console.log('💰 Connecting to Economy Voice service:', WS_URL);
    setIsConnecting(true);
    setError(null);

    try {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('💰 WebSocket connected');
        ws.send(JSON.stringify({
          type: 'start_session',
          payload: {}
        }));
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
        stopRecording();
      };

    } catch (err: any) {
      console.error('Connection error:', err);
      setError(err.message || 'Failed to connect');
      setIsConnecting(false);
    }
  }, [handleWebSocketMessage, stopRecording]);

  // Disconnect
  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'end_session' }));
      wsRef.current.close();
      wsRef.current = null;
    }
    stopRecording();
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current = null;
    }
    setIsConnected(false);
    setSessionId(null);
  }, [stopRecording]);

  // Send text message (fallback)
  const sendTextMessage = useCallback(() => {
    if (!wsRef.current || !textInput.trim()) return;

    wsRef.current.send(JSON.stringify({
      type: 'text_message',
      payload: { text: textInput.trim() }
    }));

    setTextInput('');
  }, [textInput]);

  // Toggle recording
  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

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
    if (isRecording) return { text: 'Recording...', color: 'bg-red-500', animate: true };
    if (isConnected) return { text: 'Ready', color: 'bg-green-500', animate: false };
    return { text: 'Disconnected', color: 'bg-gray-400', animate: false };
  };

  const status = getStatus();

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-900 via-teal-900 to-cyan-900 p-6">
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
                  <span className="text-3xl">💰</span>
                  Economy Voice Agent
                </h1>
                <p className="text-teal-200 text-sm">Whisper + TTS + GPT-4o-mini - 10x Cheaper!</p>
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
                    Start Economy Session
                  </>
                )}
              </button>
            ) : (
              <>
                <button
                  onClick={toggleRecording}
                  disabled={isProcessing || isSpeaking}
                  className={`flex-1 ${
                    isRecording
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-teal-600 hover:bg-teal-700'
                  } disabled:bg-gray-600 text-white py-3 px-6 rounded-lg font-semibold transition flex items-center justify-center gap-2`}
                >
                  {isRecording ? (
                    <>
                      <div className="w-4 h-4 bg-white rounded-full animate-pulse"></div>
                      Stop Recording
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                      </svg>
                      Hold to Talk
                    </>
                  )}
                </button>
                <button
                  onClick={disconnect}
                  className="bg-gray-600 hover:bg-gray-700 text-white py-3 px-4 rounded-lg font-semibold transition"
                >
                  End
                </button>
              </>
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
                {conversation.length === 0 && (
                  <div className="text-center text-teal-300 py-8">
                    <p className="text-lg mb-2">No conversation yet</p>
                    <p className="text-sm">Click "Start Economy Session" to begin</p>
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
                    placeholder="Type a message (or use voice)..."
                    className="flex-1 bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-teal-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    onClick={sendTextMessage}
                    disabled={!textInput.trim() || isProcessing}
                    className="bg-teal-600 hover:bg-teal-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg transition"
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
                {/* Recording indicator */}
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    isRecording ? 'bg-red-500 animate-pulse' : 'bg-white/10'
                  }`}>
                    <svg className={`w-6 h-6 ${isRecording ? 'text-white' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-white font-medium">Recording</p>
                    <p className={`text-sm ${isRecording ? 'text-red-400' : 'text-gray-400'}`}>
                      {isRecording ? 'Recording...' : 'Click button to talk'}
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
                      {isSpeaking ? 'Playing response...' : 'Silent'}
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

            {/* Cost Comparison */}
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <span>💰</span> Cost Savings
              </h3>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Realtime API:</span>
                  <span className="text-red-400 line-through">~$4-5/session</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Economy Mode:</span>
                  <span className="text-green-400 font-bold">~$0.20-0.50/session</span>
                </div>
                <div className="border-t border-white/20 pt-3 mt-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-teal-300">You save:</span>
                    <span className="text-teal-400 font-bold">~90%!</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Features */}
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
              <h3 className="text-lg font-semibold text-white mb-4">How It Works</h3>
              <ul className="space-y-2 text-sm text-teal-200">
                <li className="flex items-center gap-2">
                  <span className="text-lg">1.</span>
                  Whisper transcribes your voice
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-lg">2.</span>
                  GPT-4o-mini generates response
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-lg">3.</span>
                  TTS converts text to speech
                </li>
                <li className="flex items-center gap-2 pt-2 text-yellow-300">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  ~1-2 sec latency (vs instant)
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
