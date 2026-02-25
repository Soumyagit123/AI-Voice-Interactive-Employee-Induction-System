'use client';

import { useEffect, useRef, useState } from 'react';

interface VoiceActivationProps {
  wakeWord?: string; // Default: "hello assistant"
  onQuestionDetected: (questionText: string) => void;
  isEnabled: boolean; // Control when to listen
}

/**
 * Voice Activation Component with Wake Word Detection
 *
 * Continuously listens for wake word ("Hello Assistant")
 * When detected, starts recording full question
 * Automatically stops after silence
 */
export default function VoiceActivation({
  wakeWord = 'hello assistant',
  onQuestionDetected,
  isEnabled,
}: VoiceActivationProps) {
  const [isListening, setIsListening] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [currentTranscript, setCurrentTranscript] = useState('');
  const [status, setStatus] = useState<'idle' | 'listening' | 'recording' | 'processing'>('idle');

  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const recordingStartTimeRef = useRef<number>(0);
  const isRecordingRef = useRef<boolean>(false);

  useEffect(() => {
    // Check if browser supports Web Speech API
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      console.error('Web Speech API not supported in this browser');
      return;
    }

    // Initialize speech recognition
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      console.log('🎤 Voice recognition started - listening for wake word');
      setIsListening(true);
      setStatus('listening');
    };

    recognition.onresult = (event: any) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript.toLowerCase().trim();

        if (event.results[i].isFinal) {
          finalTranscript += transcript + ' ';
        } else {
          interimTranscript += transcript;
        }
      }

      const fullTranscript = (finalTranscript + interimTranscript).toLowerCase();
      setCurrentTranscript(fullTranscript);

      // Check for wake word with multiple variations
      const wakeWordVariations = [
        'hello assistant',
        'hello assistance',
        'hello system',
        'hey assistant',
        'hi assistant',
        'ok assistant'
      ];

      let detectedWakeWord = null;
      for (const variation of wakeWordVariations) {
        if (fullTranscript.includes(variation)) {
          detectedWakeWord = variation;
          break;
        }
      }

      if (!isRecordingRef.current && detectedWakeWord) {
        console.log(`✅ Wake word detected: "${detectedWakeWord}"! Starting to record question...`);
        isRecordingRef.current = true;
        setIsRecording(true);
        setStatus('recording');
        recordingStartTimeRef.current = Date.now();

        // Remove wake word from transcript
        const questionStart = fullTranscript.indexOf(detectedWakeWord) + detectedWakeWord.length;
        const questionText = fullTranscript.slice(questionStart).trim();
        setCurrentTranscript(questionText);
      }

      // If recording, accumulate the question
      if (isRecordingRef.current) {
        // Remove all wake word variations if they appear in the transcript
        let cleanedTranscript = fullTranscript;
        for (const variation of wakeWordVariations) {
          cleanedTranscript = cleanedTranscript.replace(variation, '');
        }
        cleanedTranscript = cleanedTranscript.trim();
        setCurrentTranscript(cleanedTranscript);

        // Reset silence timer
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
        }

        // Set new silence timer (2 seconds of silence = end of question)
        silenceTimerRef.current = setTimeout(() => {
          if (isRecordingRef.current && cleanedTranscript.length > 0) {
            console.log('✅ Question complete:', cleanedTranscript);
            finishRecording(cleanedTranscript);
          }
        }, 2000);
      }
    };

    recognition.onerror = (event: any) => {
      // Ignore 'no-speech' errors - they're normal when user isn't speaking
      if (event.error === 'no-speech') {
        console.log('👂 Listening... (no speech detected yet)');
        return;
      }

      // Ignore 'aborted' errors - they happen when we manually stop
      if (event.error === 'aborted') {
        console.log('🛑 Recognition aborted (normal)');
        return;
      }

      // Log other errors
      console.error('❌ Speech recognition error:', event.error);

      // Restart on most errors (except aborted and no-speech)
      const errorsToRestart = ['audio-capture', 'network', 'not-allowed', 'service-not-allowed'];
      if (errorsToRestart.includes(event.error)) {
        console.log(`🔄 Attempting to restart after ${event.error} error...`);
        setTimeout(() => {
          if (isEnabled && recognitionRef.current && !isRecordingRef.current) {
            try {
              recognitionRef.current.start();
            } catch (e) {
              console.log('⚠️ Failed to restart recognition');
            }
          }
        }, 1000);
      }
    };

    recognition.onend = () => {
      console.log('🔴 Voice recognition ended - attempting restart...');
      setIsListening(false);

      // Automatically restart if still enabled (but not if we're in the middle of recording)
      if (isEnabled && !isRecordingRef.current) {
        setTimeout(() => {
          if (recognitionRef.current && isEnabled) {
            try {
              console.log('🔄 Restarting voice recognition...');
              recognition.start();
            } catch (e) {
              console.log('⚠️ Recognition already running or failed to restart');
            }
          }
        }, 500); // Reduced delay for faster restart
      }
    };

    // Start recognition when enabled
    if (isEnabled) {
      try {
        recognition.start();
      } catch (e) {
        console.log('Recognition already running');
      }
    }

    return () => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, [isEnabled, wakeWord, isRecording]);

  const finishRecording = (questionText: string) => {
    console.log('📤 Sending question to backend:', questionText);
    setStatus('processing');

    // Clear silence timer
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    // Send question to parent
    onQuestionDetected(questionText);

    // Reset for next question immediately
    isRecordingRef.current = false;
    setIsRecording(false);
    setCurrentTranscript('');

    // Return to listening mode immediately (no delay)
    // The speech recognition will continue automatically
    console.log('🎤 Resetting to listening mode - ready for next question');
    setStatus('listening');
  };

  const getStatusColor = () => {
    switch (status) {
      case 'listening':
        return 'bg-blue-500';
      case 'recording':
        return 'bg-red-500 animate-pulse';
      case 'processing':
        return 'bg-yellow-500';
      default:
        return 'bg-gray-400';
    }
  };

  const getStatusText = () => {
    switch (status) {
      case 'listening':
        return `Say "${wakeWord}" to ask a question`;
      case 'recording':
        return 'Listening to your question...';
      case 'processing':
        return 'Processing your question...';
      default:
        return 'Voice activation disabled';
    }
  };

  if (!isEnabled) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 bg-white rounded-lg shadow-lg p-4 max-w-sm z-50">
      <div className="flex items-center gap-3">
        {/* Status indicator */}
        <div className={`w-4 h-4 rounded-full ${getStatusColor()}`} />

        <div className="flex-1">
          <p className="text-sm font-medium text-gray-900">
            {getStatusText()}
          </p>

          {currentTranscript && (
            <p className="text-xs text-gray-600 mt-1 italic">
              "{currentTranscript}"
            </p>
          )}
        </div>

        {/* Microphone icon */}
        <div className="relative">
          {status === 'recording' && (
            <div className="absolute inset-0 animate-ping">
              <svg className="w-6 h-6 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
              </svg>
            </div>
          )}
          <svg
            className={`w-6 h-6 ${status === 'recording' ? 'text-red-500' : 'text-blue-500'}`}
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
          </svg>
        </div>
      </div>

      {/* Instructions */}
      {status === 'listening' && (
        <div className="mt-3 p-2 bg-blue-50 rounded text-xs text-blue-700">
          <strong>💡 Tip:</strong> Just say "Hello" followed by your question.
          No need to click anything!
        </div>
      )}
    </div>
  );
}
