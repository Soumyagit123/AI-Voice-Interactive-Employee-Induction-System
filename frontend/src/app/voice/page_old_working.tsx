'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

// Define orientation phases
const ORIENTATION_PHASES = [
  {
    id: 1,
    title: "Company Overview",
    text: "Welcome to our company! Let me tell you about our mission, vision, and core values that drive everything we do."
  },
  {
    id: 2,
    title: "Workplace Policies",
    text: "Now, let's go over important workplace policies including attendance, code of conduct, and professional expectations."
  },
  {
    id: 3,
    title: "Benefits & Compensation",
    text: "Let me explain your benefits package, including health insurance, retirement plans, and other perks."
  },
  {
    id: 4,
    title: "Leave Policies",
    text: "Here's information about vacation time, sick leave, and other time-off policies you should know about."
  },
  {
    id: 5,
    title: "Resources & Support",
    text: "Finally, let me show you the resources available to help you succeed in your role."
  }
];

export default function VoiceOrientationPage() {
  // State
  const [hasStarted, setHasStarted] = useState(false);
  const [currentPhase, setCurrentPhase] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [wakeWordActive, setWakeWordActive] = useState(false);
  const [transcript, setTranscript] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [currentAudio, setCurrentAudio] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState<any[]>([]);

  // Refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<any>(null);

  // Add transcript message
  const addTranscript = useCallback((message: string, type: 'system' | 'user' | 'assistant' = 'system') => {
    setTranscript(prev => [...prev, `[${type.toUpperCase()}] ${message}`]);
  }, []);

  // Play audio
  const playAudio = useCallback((url: string, onEnd?: () => void) => {
    setIsPlaying(true);
    const audio = new Audio(`http://localhost:3000${url}`);
    audioRef.current = audio;

    audio.onended = () => {
      setIsPlaying(false);
      if (onEnd) onEnd();
    };

    audio.onerror = (e) => {
      console.error('Audio playback error:', e);
      setIsPlaying(false);
      setError('Failed to play audio');
    };

    audio.play().catch(err => {
      console.error('Play error:', err);
      setError('Please click anywhere to enable audio');
    });
  }, []);

  // Initialize wake word detection
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError('Speech recognition not supported in this browser. Please use Chrome.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      const last = event.results.length - 1;
      const text = event.results[last][0].transcript.toLowerCase().trim();

      console.log('Heard:', text);

      // Check for wake word
      if (text.includes('hello assistant') || text.includes('hello dine')) {
        console.log('Wake word detected!');

        // Stop current audio if playing
        if (audioRef.current) {
          audioRef.current.pause();
          setIsPlaying(false);
        }

        // Extract question if it's in the same utterance
        let question = text;
        if (text.includes('hello assistant')) {
          question = text.split('hello assistant')[1].trim();
        } else if (text.includes('hello dine')) {
          question = text.split('hello dine')[1].trim();
        }

        if (question && question.length > 0) {
          // Question was spoken right after wake word
          console.log('Question captured immediately:', question);
          addTranscript(`Wake word detected! Processing: "${question}"`, 'system');
          handleVoiceQuestion(question);
        } else {
          // No question yet, wait for next utterance
          setWakeWordActive(true);
          setIsListening(true);
          addTranscript('Wake word detected! Listening for your question...', 'system');
        }
      } else if (wakeWordActive && isListening) {
        // Capture the question
        console.log('Question captured:', text);
        setIsListening(false);
        setWakeWordActive(false);
        handleVoiceQuestion(text);
      }
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      // Ignore 'aborted' and 'no-speech' errors - they're normal
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setError(`Speech recognition error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      // Auto-restart - always keep listening for wake word
      try {
        recognition.start();
      } catch (err) {
        console.log('Recognition already started');
      }
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, [wakeWordActive, isListening, currentPhase, addTranscript]);

  // Start wake word listening
  const startWakeWordDetection = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.start();
        addTranscript('Wake word detection started. Say "Hello Assistant" to ask a question.', 'system');
      } catch (err) {
        console.log('Recognition already started');
      }
    }
  }, [addTranscript]);

  // Handle voice question
  const handleVoiceQuestion = async (questionText: string) => {
    addTranscript(questionText, 'user');
    setAnswer('');
    setSources([]);

    try {
      const response = await fetch('http://localhost:3000/api/orientation/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isVoice: false,
          questionText,
          sessionId: 'demo',
          employeeId: 'user',
        }),
      });

      const data = await response.json();

      if (data.success) {
        setAnswer(data.answer);
        setSources(data.sources || []);
        addTranscript(data.answer, 'assistant');

        // Play answer audio
        if (data.audioUrl) {
          playAudio(data.audioUrl, () => {
            // After answer, restart wake word detection
            setTimeout(() => {
              startWakeWordDetection();
            }, 1000);
          });
        }
      }
    } catch (err) {
      console.error('Error:', err);
      setError('Failed to process question');
    }
  };

  // Load welcome message (moved to be callable by button)
  const loadWelcome = async () => {
    try {
      const response = await fetch('http://localhost:3000/api/orientation/welcome');
      const data = await response.json();

      if (data.success) {
        addTranscript(data.text, 'assistant');

        // Play welcome audio
        playAudio(data.audioUrl, () => {
          // After welcome, start first phase
          setTimeout(() => {
            startPhase(0);
          }, 2000);
        });
      }
    } catch (err) {
      console.error('Welcome load error:', err);
      setError('Failed to load welcome message');
    }
  };

  // Handle start button click
  const handleStartOrientation = () => {
    setHasStarted(true);
    loadWelcome();
  };

  // Start an orientation phase
  const startPhase = async (phaseIndex: number) => {
    if (phaseIndex >= ORIENTATION_PHASES.length) {
      addTranscript('Orientation complete! Feel free to ask any questions using "Hello Assistant"', 'system');
      startWakeWordDetection();
      return;
    }

    const phase = ORIENTATION_PHASES[phaseIndex];
    setCurrentPhase(phaseIndex + 1);

    addTranscript(`Phase ${phaseIndex + 1}: ${phase.title}`, 'system');
    addTranscript(phase.text, 'assistant');

    // Generate TTS for phase
    try {
      const response = await fetch('http://localhost:3000/api/orientation/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isVoice: false,
          questionText: `Present this orientation content: ${phase.title}. ${phase.text}`,
          sessionId: 'demo',
          employeeId: 'system',
        }),
      });

      const data = await response.json();

      if (data.success && data.audioUrl) {
        playAudio(data.audioUrl, () => {
          // After phase, ask if they have questions
          askForQuestions(phaseIndex);
        });
      }
    } catch (err) {
      console.error('Phase error:', err);
      askForQuestions(phaseIndex);
    }
  };

  // Ask if user has questions
  const askForQuestions = (phaseIndex: number) => {
    const message = "Do you have any questions about this? Say 'Hello Assistant' followed by your question, or I'll continue in a moment.";
    addTranscript(message, 'assistant');

    // Generate TTS for question prompt
    fetch('http://localhost:3000/api/orientation/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isVoice: false,
        questionText: message,
        sessionId: 'demo',
        employeeId: 'system',
      }),
    })
    .then(r => r.json())
    .then(data => {
      if (data.success && data.audioUrl) {
        playAudio(data.audioUrl, () => {
          // Start wake word detection
          startWakeWordDetection();

          // Auto-advance to next phase after 10 seconds if no question
          setTimeout(() => {
            if (!isListening && !isPlaying) {
              startPhase(phaseIndex + 1);
            }
          }, 10000);
        });
      }
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-blue-50 to-purple-50 p-6">
      {/* Start Orientation Button Overlay */}
      {!hasStarted && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-12 max-w-lg text-center">
            <div className="text-6xl mb-6">🎙️</div>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Welcome to HR Orientation
            </h2>
            <p className="text-gray-600 mb-8 text-lg">
              I'm your AI orientation assistant. Click below to begin your interactive onboarding journey with voice guidance.
            </p>
            <button
              onClick={handleStartOrientation}
              className="w-full bg-indigo-600 text-white py-4 px-8 rounded-lg hover:bg-indigo-700 transition font-semibold text-xl shadow-lg"
            >
              Start Orientation
            </button>
            <p className="text-gray-500 text-sm mt-4">
              Make sure your microphone and speakers are enabled
            </p>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-xl p-8 mb-6">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">
            HR Orientation Assistant
          </h1>
          <p className="text-gray-600 text-lg">
            Welcome! I'll guide you through your onboarding journey.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Status Card */}
            <div className="bg-white rounded-2xl shadow-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold text-gray-900">Status</h2>
                <div className="flex items-center gap-3">
                  {isPlaying && (
                    <div className="flex items-center gap-2 text-blue-600">
                      <div className="w-2 h-2 bg-blue-600 rounded-full animate-pulse"></div>
                      <span className="text-sm font-medium">Speaking...</span>
                    </div>
                  )}
                  {isListening && (
                    <div className="flex items-center gap-2 text-green-600">
                      <div className="w-2 h-2 bg-green-600 rounded-full animate-pulse"></div>
                      <span className="text-sm font-medium">Listening...</span>
                    </div>
                  )}
                  {wakeWordActive && (
                    <div className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-medium">
                      Ready for question
                    </div>
                  )}
                </div>
              </div>

              {/* Progress */}
              {currentPhase > 0 && (
                <div className="mb-4">
                  <div className="flex justify-between text-sm text-gray-600 mb-2">
                    <span>Phase {currentPhase} of {ORIENTATION_PHASES.length}</span>
                    <span>{Math.round((currentPhase / ORIENTATION_PHASES.length) * 100)}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div
                      className="bg-indigo-600 h-3 rounded-full transition-all duration-500"
                      style={{ width: `${(currentPhase / ORIENTATION_PHASES.length) * 100}%` }}
                    ></div>
                  </div>
                </div>
              )}

              {/* Current Phase */}
              {currentPhase > 0 && currentPhase <= ORIENTATION_PHASES.length && (
                <div className="p-4 bg-indigo-50 rounded-lg border-2 border-indigo-200">
                  <h3 className="font-semibold text-indigo-900 mb-2">
                    {ORIENTATION_PHASES[currentPhase - 1].title}
                  </h3>
                  <p className="text-indigo-700 text-sm">
                    {ORIENTATION_PHASES[currentPhase - 1].text}
                  </p>
                </div>
              )}

              {/* Instructions */}
              <div className="mt-6 p-4 bg-green-50 rounded-lg border-2 border-green-200">
                <h3 className="font-semibold text-green-900 mb-2 flex items-center gap-2">
                  <span>💡</span> How to ask questions:
                </h3>
                <ol className="text-green-800 text-sm space-y-1 list-decimal list-inside">
                  <li>Say <strong>"Hello Assistant"</strong> or <strong>"Hello Dine"</strong></li>
                  <li>Wait for the listening indicator</li>
                  <li>Ask your question clearly</li>
                  <li>Get answer with voice + sources from knowledge base</li>
                </ol>
              </div>

              {/* Error Display */}
              {error && (
                <div className="mt-4 p-4 bg-red-50 rounded-lg border-2 border-red-200">
                  <p className="text-red-800 text-sm">{error}</p>
                </div>
              )}
            </div>

            {/* Answer Display */}
            {answer && (
              <div className="bg-white rounded-2xl shadow-xl p-6">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Answer</h2>
                <p className="text-gray-700 leading-relaxed mb-4">{answer}</p>

                {sources.length > 0 && (
                  <div className="mt-4 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                    <h3 className="font-semibold text-yellow-900 mb-2">
                      📚 Sources ({sources.length})
                    </h3>
                    <ul className="text-yellow-800 text-sm space-y-1">
                      {sources.map((source, idx) => (
                        <li key={idx}>• {source}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Transcript Sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-xl p-6 sticky top-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Live Transcript</h2>
              <div className="space-y-2 max-h-[600px] overflow-y-auto">
                {transcript.length === 0 ? (
                  <p className="text-gray-500 text-sm text-center py-8">
                    Waiting to start...
                  </p>
                ) : (
                  transcript.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg text-sm ${
                        msg.startsWith('[USER]')
                          ? 'bg-blue-50 text-blue-900 border border-blue-200'
                          : msg.startsWith('[ASSISTANT]')
                          ? 'bg-green-50 text-green-900 border border-green-200'
                          : 'bg-gray-50 text-gray-700 border border-gray-200'
                      }`}
                    >
                      {msg.replace(/^\[.*?\]\s/, '')}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
