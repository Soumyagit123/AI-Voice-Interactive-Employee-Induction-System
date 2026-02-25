/**
 * Economy Audio Manager for Economy Pari Voice Agent
 * Uses WebM/Opus recording (for Whisper) and MP3 playback (from TTS)
 * Cheaper alternative to PCM16/24kHz used by Realtime API
 */

export type AudioManagerState =
  | 'idle'
  | 'initializing'
  | 'ready'
  | 'recording'
  | 'playing'
  | 'error';

export interface EconomyAudioManagerCallbacks {
  onStateChange: (state: AudioManagerState) => void;
  onRecordingComplete: (audioBlob: Blob) => void; // WebM audio blob for Whisper
  onAmplitude: (amplitude: number) => void; // 0-1 for lip sync
  onError: (error: string) => void;
  onPlaybackComplete?: () => void;
}

export class EconomyAudioManager {
  private state: AudioManagerState = 'idle';
  private callbacks: EconomyAudioManagerCallbacks;

  // Recording
  private mediaRecorder: MediaRecorder | null = null;
  private micStream: MediaStream | null = null;
  private audioChunks: Blob[] = [];
  private isRecording: boolean = false;

  // Playback
  private audioContext: AudioContext | null = null;
  private audioElement: HTMLAudioElement | null = null;
  private playbackQueue: string[] = []; // Base64 MP3 audio
  private isPlaying: boolean = false;
  private analyser: AnalyserNode | null = null;
  private amplitudeInterval: number | null = null;

  // Silence detection
  private silenceDetector: AnalyserNode | null = null;
  private silenceCheckInterval: number | null = null;
  private silenceStartTime: number | null = null;
  private readonly SILENCE_THRESHOLD = 0.02;
  private readonly SILENCE_DURATION_MS = 1500; // Stop after 1.5s of silence

  constructor(callbacks: EconomyAudioManagerCallbacks) {
    this.callbacks = callbacks;
  }

  /**
   * Initialize audio and request microphone permission
   */
  async initialize(): Promise<boolean> {
    this.setState('initializing');

    try {
      // Request microphone access
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      // Create audio context for playback
      this.audioContext = new AudioContext();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;

      // Create silence detector
      this.silenceDetector = this.audioContext.createAnalyser();
      this.silenceDetector.fftSize = 256;

      // Connect mic to silence detector
      const micSource = this.audioContext.createMediaStreamSource(this.micStream);
      micSource.connect(this.silenceDetector);

      this.setState('ready');
      console.log('🎤 Economy Audio Manager initialized');
      return true;
    } catch (error) {
      console.error('❌ Economy Audio Manager initialization error:', error);
      this.callbacks.onError(
        error instanceof Error ? error.message : 'Failed to initialize audio'
      );
      this.setState('error');
      return false;
    }
  }

  /**
   * Start recording audio (WebM format for Whisper)
   */
  startRecording(): void {
    if (!this.micStream) {
      this.callbacks.onError('Microphone not initialized');
      return;
    }

    if (this.isRecording) return;

    // Clear previous chunks
    this.audioChunks = [];

    // Create MediaRecorder with WebM/Opus format
    this.mediaRecorder = new MediaRecorder(this.micStream, {
      mimeType: 'audio/webm;codecs=opus',
    });

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.audioChunks.push(event.data);
      }
    };

    this.mediaRecorder.onstop = () => {
      const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
      this.callbacks.onRecordingComplete(audioBlob);
      this.audioChunks = [];
    };

    this.mediaRecorder.start(100); // Collect data every 100ms
    this.isRecording = true;
    this.setState('recording');

    // Start silence detection
    this.startSilenceDetection();

    console.log('🎙️ Recording started (WebM/Opus)');
  }

  /**
   * Stop recording and trigger callback with audio blob
   */
  stopRecording(): void {
    if (!this.isRecording || !this.mediaRecorder) return;

    this.stopSilenceDetection();
    this.mediaRecorder.stop();
    this.isRecording = false;
    this.setState('ready');

    console.log('🎙️ Recording stopped');
  }

  /**
   * Start silence detection to auto-stop recording
   */
  private startSilenceDetection(): void {
    if (!this.silenceDetector) return;

    const dataArray = new Uint8Array(this.silenceDetector.frequencyBinCount);
    this.silenceStartTime = null;

    this.silenceCheckInterval = window.setInterval(() => {
      if (!this.silenceDetector || !this.isRecording) return;

      this.silenceDetector.getByteFrequencyData(dataArray);

      // Calculate RMS amplitude
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i] * dataArray[i];
      }
      const rms = Math.sqrt(sum / dataArray.length) / 255;

      // Track silence duration
      if (rms < this.SILENCE_THRESHOLD) {
        if (this.silenceStartTime === null) {
          this.silenceStartTime = Date.now();
        } else if (Date.now() - this.silenceStartTime > this.SILENCE_DURATION_MS) {
          // Silence detected - stop recording
          console.log('🤫 Silence detected, stopping recording');
          this.stopRecording();
        }
      } else {
        this.silenceStartTime = null;
      }
    }, 100);
  }

  /**
   * Stop silence detection
   */
  private stopSilenceDetection(): void {
    if (this.silenceCheckInterval) {
      clearInterval(this.silenceCheckInterval);
      this.silenceCheckInterval = null;
    }
    this.silenceStartTime = null;
  }

  /**
   * Queue MP3 audio (base64) for playback
   */
  queueAudio(base64Audio: string): void {
    this.playbackQueue.push(base64Audio);

    // Start playback if not already playing
    if (!this.isPlaying) {
      this.playNextAudio();
    }
  }

  /**
   * Play the next audio from the queue
   */
  private async playNextAudio(): Promise<void> {
    if (this.playbackQueue.length === 0) {
      this.isPlaying = false;
      this.stopAmplitudeTracking();
      this.setState('ready');
      if (this.callbacks.onPlaybackComplete) {
        this.callbacks.onPlaybackComplete();
      }
      return;
    }

    this.isPlaying = true;
    this.setState('playing');

    const base64Audio = this.playbackQueue.shift()!;

    try {
      // Create audio element for MP3 playback
      if (this.audioElement) {
        this.audioElement.pause();
        this.audioElement = null;
      }

      this.audioElement = new Audio(`data:audio/mp3;base64,${base64Audio}`);

      // Simple amplitude simulation for lip sync (since we can't easily connect to analyser)
      this.startSimulatedAmplitude();

      this.audioElement.onended = () => {
        this.stopSimulatedAmplitude();
        this.playNextAudio();
      };

      this.audioElement.onerror = (error) => {
        console.error('Audio playback error:', error);
        this.stopSimulatedAmplitude();
        this.playNextAudio();
      };

      await this.audioElement.play();
    } catch (error) {
      console.error('Error playing audio:', error);
      this.stopSimulatedAmplitude();
      this.playNextAudio();
    }
  }

  /**
   * Start simulated amplitude for lip sync during playback
   */
  private simulatedAmplitudeInterval: number | null = null;

  private startSimulatedAmplitude(): void {
    if (this.simulatedAmplitudeInterval) return;

    this.simulatedAmplitudeInterval = window.setInterval(() => {
      // Generate random amplitude between 0.3 and 0.8 for natural-looking lip sync
      const amplitude = 0.3 + Math.random() * 0.5;
      this.callbacks.onAmplitude(amplitude);
    }, 100);
  }

  private stopSimulatedAmplitude(): void {
    if (this.simulatedAmplitudeInterval) {
      clearInterval(this.simulatedAmplitudeInterval);
      this.simulatedAmplitudeInterval = null;
    }
    this.callbacks.onAmplitude(0);
  }

  /**
   * Stop all audio playback
   */
  stopPlayback(): void {
    if (this.audioElement) {
      this.audioElement.pause();
      this.audioElement = null;
    }
    this.playbackQueue = [];
    this.isPlaying = false;
    this.stopAmplitudeTracking();
    this.stopSimulatedAmplitude();
    this.setState('ready');
    console.log('🔇 Playback stopped');
  }

  /**
   * Start tracking amplitude for lip sync
   */
  private startAmplitudeTracking(): void {
    if (this.amplitudeInterval || !this.analyser) return;

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);

    this.amplitudeInterval = window.setInterval(() => {
      if (!this.analyser) return;

      this.analyser.getByteFrequencyData(dataArray);

      // Calculate RMS amplitude
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i] * dataArray[i];
      }
      const rms = Math.sqrt(sum / dataArray.length);
      const amplitude = Math.min(1, rms / 128);

      this.callbacks.onAmplitude(amplitude);
    }, 50);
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
   * Check if currently playing
   */
  isCurrentlyPlaying(): boolean {
    return this.isPlaying;
  }

  /**
   * Check if currently recording
   */
  isCurrentlyRecording(): boolean {
    return this.isRecording;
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
    console.log('🎤 Economy Audio Manager destroyed');
  }
}
