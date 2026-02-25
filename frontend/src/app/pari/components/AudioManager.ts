/**
 * Audio Manager for Pari Voice Agent
 * Handles microphone capture and audio playback
 */

export type AudioManagerState =
  | 'idle'
  | 'initializing'
  | 'ready'
  | 'recording'
  | 'playing'
  | 'error';

export interface AudioManagerCallbacks {
  onStateChange: (state: AudioManagerState) => void;
  onAudioChunk: (chunk: string) => void; // Base64 PCM16
  onAmplitude: (amplitude: number) => void; // 0-1 for lip sync
  onError: (error: string) => void;
  onPlaybackComplete?: () => void; // Called when all queued audio has finished playing
}

export class AudioManager {
  private state: AudioManagerState = 'idle';
  private callbacks: AudioManagerCallbacks;

  // Audio Context and nodes
  private audioContext: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null;

  // Playback
  private playbackQueue: ArrayBuffer[] = [];
  private isPlaying: boolean = false;
  private playbackAnalyser: AnalyserNode | null = null;
  private amplitudeInterval: number | null = null;

  // Constants
  private readonly SAMPLE_RATE = 24000; // OpenAI Realtime API uses 24kHz
  private readonly BUFFER_SIZE = 4096;

  constructor(callbacks: AudioManagerCallbacks) {
    this.callbacks = callbacks;
  }

  /**
   * Initialize audio context and request microphone permission
   */
  async initialize(): Promise<boolean> {
    this.setState('initializing');

    try {
      // Create audio context with 24kHz sample rate
      this.audioContext = new AudioContext({
        sampleRate: this.SAMPLE_RATE,
      });

      // Request microphone access
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: this.SAMPLE_RATE,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      // Create nodes
      this.micSource = this.audioContext.createMediaStreamSource(this.micStream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;

      // Create script processor for capturing audio
      this.scriptProcessor = this.audioContext.createScriptProcessor(
        this.BUFFER_SIZE,
        1,
        1
      );

      // Connect nodes (but don't start processing yet)
      this.micSource.connect(this.analyser);

      // Create playback analyser for lip sync
      this.playbackAnalyser = this.audioContext.createAnalyser();
      this.playbackAnalyser.fftSize = 256;

      this.setState('ready');
      console.log('🎤 Audio Manager initialized');
      return true;
    } catch (error) {
      console.error('❌ Audio Manager initialization error:', error);
      this.callbacks.onError(
        error instanceof Error ? error.message : 'Failed to initialize audio'
      );
      this.setState('error');
      return false;
    }
  }

  /**
   * Start capturing microphone audio
   */
  startRecording(): void {
    if (!this.audioContext || !this.micSource || !this.scriptProcessor) {
      this.callbacks.onError('Audio not initialized');
      return;
    }

    if (this.state === 'recording') return;

    // Handle audio processing
    this.scriptProcessor.onaudioprocess = (event) => {
      const inputData = event.inputBuffer.getChannelData(0);

      // Convert Float32 to PCM16
      const pcm16 = this.float32ToPCM16(inputData);

      // Convert to base64
      const base64 = this.arrayBufferToBase64(pcm16.buffer as ArrayBuffer);

      // Send to callback
      this.callbacks.onAudioChunk(base64);
    };

    // Connect processor
    this.analyser!.connect(this.scriptProcessor);
    this.scriptProcessor.connect(this.audioContext.destination);

    this.setState('recording');
    console.log('🎙️ Recording started');
  }

  /**
   * Stop capturing microphone audio
   */
  stopRecording(): void {
    if (this.state !== 'recording') return;

    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect();
      this.scriptProcessor.onaudioprocess = null;
    }

    this.setState('ready');
    console.log('🎙️ Recording stopped');
  }

  /**
   * Add audio chunk to playback queue
   */
  queueAudio(base64Audio: string): void {
    try {
      const pcm16 = this.base64ToArrayBuffer(base64Audio);
      this.playbackQueue.push(pcm16);

      // Start playback if not already playing
      if (!this.isPlaying) {
        this.playNextChunk();
      }
    } catch (error) {
      console.error('Error queueing audio:', error);
    }
  }

  /**
   * Play the next chunk from the queue
   */
  private async playNextChunk(): Promise<void> {
    if (this.playbackQueue.length === 0 || !this.audioContext) {
      this.isPlaying = false;
      this.stopAmplitudeTracking();
      // Notify that all audio has finished playing
      if (this.callbacks.onPlaybackComplete) {
        this.callbacks.onPlaybackComplete();
      }
      return;
    }

    this.isPlaying = true;
    this.setState('playing');

    const pcm16 = this.playbackQueue.shift()!;

    try {
      // Convert PCM16 to Float32
      const float32 = this.pcm16ToFloat32(new Int16Array(pcm16));

      // Create audio buffer
      const audioBuffer = this.audioContext.createBuffer(
        1,
        float32.length,
        this.SAMPLE_RATE
      );
      audioBuffer.getChannelData(0).set(float32);

      // Create source and connect to analyser
      const source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;

      source.connect(this.playbackAnalyser!);
      this.playbackAnalyser!.connect(this.audioContext.destination);

      // Start amplitude tracking
      this.startAmplitudeTracking();

      // Play
      source.start();

      // When done, play next chunk
      source.onended = () => {
        this.playNextChunk();
      };
    } catch (error) {
      console.error('Error playing audio:', error);
      this.playNextChunk();
    }
  }

  /**
   * Stop all audio playback immediately
   */
  stopPlayback(): void {
    this.playbackQueue = [];
    this.isPlaying = false;
    this.stopAmplitudeTracking();
    this.setState('ready');
    console.log('🔇 Playback stopped');
  }

  /**
   * Start tracking amplitude for lip sync
   */
  private startAmplitudeTracking(): void {
    if (this.amplitudeInterval) return;

    const dataArray = new Uint8Array(this.playbackAnalyser!.frequencyBinCount);

    this.amplitudeInterval = window.setInterval(() => {
      if (!this.playbackAnalyser) return;

      this.playbackAnalyser.getByteFrequencyData(dataArray);

      // Calculate RMS amplitude
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i] * dataArray[i];
      }
      const rms = Math.sqrt(sum / dataArray.length);

      // Normalize to 0-1
      const amplitude = Math.min(1, rms / 128);

      this.callbacks.onAmplitude(amplitude);
    }, 50); // 20fps for lip sync
  }

  /**
   * Stop amplitude tracking
   */
  private stopAmplitudeTracking(): void {
    if (this.amplitudeInterval) {
      clearInterval(this.amplitudeInterval);
      this.amplitudeInterval = null;
    }
    this.callbacks.onAmplitude(0);
  }

  /**
   * Convert Float32Array to Int16Array (PCM16)
   */
  private float32ToPCM16(float32: Float32Array): Int16Array {
    const pcm16 = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return pcm16;
  }

  /**
   * Convert Int16Array (PCM16) to Float32Array
   */
  private pcm16ToFloat32(pcm16: Int16Array): Float32Array {
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / (pcm16[i] < 0 ? 0x8000 : 0x7fff);
    }
    return float32;
  }

  /**
   * Convert ArrayBuffer to Base64
   */
  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  /**
   * Convert Base64 to ArrayBuffer
   */
  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  /**
   * Set state and notify callback
   */
  private setState(state: AudioManagerState): void {
    this.state = state;
    this.callbacks.onStateChange(state);
  }

  /**
   * Get current state
   */
  getState(): AudioManagerState {
    return this.state;
  }

  /**
   * Check if currently playing audio
   */
  isCurrentlyPlaying(): boolean {
    return this.isPlaying;
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    this.stopRecording();
    this.stopPlayback();

    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => track.stop());
    }

    if (this.audioContext) {
      this.audioContext.close();
    }

    this.setState('idle');
    console.log('🎤 Audio Manager destroyed');
  }
}
