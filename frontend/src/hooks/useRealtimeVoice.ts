import { useState, useEffect, useRef, useCallback } from 'react';

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface RealtimeVoiceState {
  isConnected: boolean;
  isSessionActive: boolean;
  isSpeaking: boolean;
  userTranscript: string;
  assistantTranscript: string;
  conversationHistory: ConversationMessage[];
  error: string | null;
  status: 'idle' | 'connecting' | 'ready' | 'listening' | 'speaking' | 'processing' | 'error';
}

export interface UseRealtimeVoiceOptions {
  backendUrl: string;
  sessionId?: string;
  employeeId?: string;
  autoStart?: boolean;
}

/**
 * Custom React hook for managing OpenAI Realtime Voice API connections
 * Handles WebSocket communication, audio capture, and playback
 */
export function useRealtimeVoice(options: UseRealtimeVoiceOptions) {
  const {
    backendUrl,
    sessionId,
    employeeId = 'guest',
    autoStart = false,
  } = options;

  const [state, setState] = useState<RealtimeVoiceState>({
    isConnected: false,
    isSessionActive: false,
    isSpeaking: false,
    userTranscript: '',
    assistantTranscript: '',
    conversationHistory: [],
    error: null,
    status: 'idle',
  });

  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const audioQueueRef = useRef<Float32Array[]>([]);
  const isPlayingRef = useRef<boolean>(false);

  /**
   * Convert Float32 PCM audio to Int16 PCM
   */
  const float32ToInt16 = useCallback((float32Array: Float32Array): Int16Array => {
    const int16Array = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return int16Array;
  }, []);

  /**
   * Convert Int16 PCM to base64
   */
  const int16ToBase64 = useCallback((int16Array: Int16Array): string => {
    const bytes = new Uint8Array(int16Array.buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }, []);

  /**
   * Convert base64 to Float32Array for playback
   */
  const base64ToFloat32 = useCallback((base64: string): Float32Array => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const int16Array = new Int16Array(bytes.buffer);
    const float32Array = new Float32Array(int16Array.length);
    for (let i = 0; i < int16Array.length; i++) {
      float32Array[i] = int16Array[i] / 32768.0;
    }
    return float32Array;
  }, []);

  /**
   * Play audio chunk
   */
  const playAudioChunk = useCallback(async (audioData: Float32Array) => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext({ sampleRate: 24000 });
    }

    const audioContext = audioContextRef.current;

    // Resume audio context if suspended (browser autoplay policy)
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    const audioBuffer = audioContext.createBuffer(1, audioData.length, 24000);
    const channelData = audioBuffer.getChannelData(0);
    channelData.set(audioData);

    const source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioContext.destination);
    source.start();

    return new Promise<void>((resolve) => {
      source.onended = () => resolve();
    });
  }, []);

  /**
   * Process audio queue
   */
  const processAudioQueue = useCallback(async () => {
    if (isPlayingRef.current || audioQueueRef.current.length === 0) {
      return;
    }

    isPlayingRef.current = true;

    while (audioQueueRef.current.length > 0) {
      const audioChunk = audioQueueRef.current.shift();
      if (audioChunk) {
        await playAudioChunk(audioChunk);
      }
    }

    isPlayingRef.current = false;
  }, [playAudioChunk]);

  /**
   * Start audio capture from microphone
   */
  const startAudioCapture = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 24000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      mediaStreamRef.current = stream;

      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext({ sampleRate: 24000 });
      }

      const audioContext = audioContextRef.current;
      const source = audioContext.createMediaStreamSource(stream);

      // Use ScriptProcessorNode for audio processing
      const bufferSize = 4096;
      const processor = audioContext.createScriptProcessor(bufferSize, 1, 1);

      processor.onaudioprocess = (event) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          const inputData = event.inputBuffer.getChannelData(0);
          const int16Data = float32ToInt16(inputData);
          const base64Audio = int16ToBase64(int16Data);

          // Send audio chunk to backend
          wsRef.current.send(JSON.stringify({
            type: 'audio_chunk',
            payload: { audio: base64Audio },
          }));
        }
      };

      source.connect(processor);
      processor.connect(audioContext.destination);
      processorNodeRef.current = processor;

      console.log('🎤 Audio capture started');
    } catch (error) {
      console.error('Error starting audio capture:', error);
      setState(prev => ({
        ...prev,
        error: 'Failed to access microphone',
        status: 'error',
      }));
    }
  }, [float32ToInt16, int16ToBase64]);

  /**
   * Stop audio capture
   */
  const stopAudioCapture = useCallback(() => {
    if (processorNodeRef.current) {
      processorNodeRef.current.disconnect();
      processorNodeRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }

    console.log('🛑 Audio capture stopped');
  }, []);

  /**
   * Connect to backend WebSocket
   */
  const connect = useCallback(() => {
    if (wsRef.current) {
      console.log('WebSocket already connected');
      return;
    }

    setState(prev => ({ ...prev, status: 'connecting' }));

    const ws = new WebSocket(`${backendUrl}/ws/voice`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('✅ Connected to realtime voice service');
      setState(prev => ({
        ...prev,
        isConnected: true,
        status: 'ready',
        error: null,
      }));
    };

    ws.onmessage = async (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log('📥 Received:', data.type);

        switch (data.type) {
          case 'connected':
            console.log('Voice service ready');
            break;

          case 'session_starting':
            setState(prev => ({ ...prev, status: 'connecting' }));
            break;

          case 'session_ready':
            setState(prev => ({
              ...prev,
              isSessionActive: true,
              status: 'listening',
            }));
            // Start capturing audio
            await startAudioCapture();
            break;

          case 'speech_started':
            setState(prev => ({
              ...prev,
              isSpeaking: true,
              status: 'listening',
            }));
            break;

          case 'speech_stopped':
            setState(prev => ({
              ...prev,
              isSpeaking: false,
              status: 'processing',
            }));
            break;

          case 'user_transcript':
            setState(prev => ({
              ...prev,
              userTranscript: data.transcript,
              // Add to conversation history
              conversationHistory: [
                ...prev.conversationHistory,
                { role: 'user', content: data.transcript, timestamp: new Date() }
              ],
            }));
            break;

          case 'audio_delta':
            // Queue audio chunk for playback
            const audioChunk = base64ToFloat32(data.audio);
            audioQueueRef.current.push(audioChunk);
            processAudioQueue();
            setState(prev => ({ ...prev, status: 'speaking' }));
            break;

          case 'transcript_delta':
            setState(prev => ({
              ...prev,
              assistantTranscript: prev.assistantTranscript + data.text,
            }));
            break;

          case 'assistant_transcript':
            setState(prev => ({
              ...prev,
              assistantTranscript: data.transcript,
              status: 'listening',
              // Add to conversation history (only if it's a new complete message)
              conversationHistory: data.transcript && data.transcript.trim() ? [
                ...prev.conversationHistory,
                { role: 'assistant', content: data.transcript, timestamp: new Date() }
              ] : prev.conversationHistory,
            }));
            // Clear current transcripts for next exchange
            setTimeout(() => {
              setState(prev => ({
                ...prev,
                userTranscript: '',
                assistantTranscript: '',
              }));
            }, 3000);
            break;

          case 'error':
            console.error('Voice service error:', data.error);
            setState(prev => ({
              ...prev,
              error: data.error || 'An error occurred',
              status: 'error',
            }));
            break;

          case 'session_ended':
            setState(prev => ({
              ...prev,
              isSessionActive: false,
              status: 'idle',
            }));
            stopAudioCapture();
            break;
        }
      } catch (error) {
        console.error('Error handling message:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      setState(prev => ({
        ...prev,
        error: 'Connection error',
        status: 'error',
      }));
    };

    ws.onclose = () => {
      console.log('🔴 Disconnected from voice service');
      setState(prev => ({
        ...prev,
        isConnected: false,
        isSessionActive: false,
        status: 'idle',
      }));
      stopAudioCapture();
      wsRef.current = null;
    };
  }, [backendUrl, startAudioCapture, stopAudioCapture, base64ToFloat32, processAudioQueue]);

  /**
   * Start voice session
   */
  const startSession = useCallback(async () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      console.error('WebSocket not connected');
      return;
    }

    console.log('🎙️  Starting voice session...');

    wsRef.current.send(JSON.stringify({
      type: 'start_session',
      payload: {
        sessionId,
        employeeId,
      },
    }));
  }, [sessionId, employeeId]);

  /**
   * End voice session
   */
  const endSession = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'end_session',
        payload: {},
      }));
    }

    stopAudioCapture();
  }, [stopAudioCapture]);

  /**
   * Disconnect from WebSocket
   */
  const disconnect = useCallback(() => {
    endSession();

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
  }, [endSession]);

  /**
   * Auto-connect on mount if enabled
   */
  useEffect(() => {
    if (autoStart) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [autoStart]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    ...state,
    connect,
    disconnect,
    startSession,
    endSession,
  };
}
