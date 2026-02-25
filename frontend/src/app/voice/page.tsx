'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';

// Dynamically import voice agents to avoid SSR issues with WebSocket
const RealtimeVoiceAgent = dynamic(() => import('./RealtimeVoiceAgent'), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-indigo-900 to-blue-900 flex items-center justify-center">
      <div className="text-white text-xl">Loading Real-time Voice Agent...</div>
    </div>
  ),
});

const EconomyVoiceAgent = dynamic(() => import('./EconomyVoiceAgent'), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen bg-gradient-to-br from-green-900 via-teal-900 to-cyan-900 flex items-center justify-center">
      <div className="text-white text-xl">Loading Economy Voice Agent...</div>
    </div>
  ),
});

/**
 * Voice HR Orientation with Sections
 * Flow: Mode Selection → Loading → Welcome → Section 1 → Section 2 → ... → Final Q&A → Complete
 */

// Voice mode types
type VoiceMode = 'select' | 'custom' | 'realtime' | 'economy';

// Loading step type
interface LoadingStep {
  id: string;
  label: string;
  status: 'pending' | 'loading' | 'complete' | 'error';
  detail?: string;
}

// Initial loading steps
const INITIAL_LOADING_STEPS: LoadingStep[] = [
  { id: 'connect', label: 'Connecting to server', status: 'pending' },
  { id: 'mic', label: 'Checking microphone access', status: 'pending' },
  { id: 'data', label: 'Loading orientation data', status: 'pending' },
  { id: 'ready', label: 'Ready to start', status: 'pending' },
];

const ORIENTATION_SECTIONS = [
  {
    id: 1,
    title: "Company Overview",
    content: "Welcome to our company! We're excited to have you join our team. Our mission is to help employees succeed and grow in their careers. We're built on three core values: integrity in everything we do, innovation in how we solve problems, and collaboration across all teams. We believe that when our employees thrive, our company thrives. Let me tell you about our workplace next."
  },
  {
    id: 2,
    title: "Workplace Policies",
    content: "Let me share our workplace policies with you. Our standard work hours are 9 AM to 6 PM, Monday through Friday. We follow a business casual dress code - you can dress comfortably while maintaining a professional appearance. We're committed to maintaining a respectful, inclusive environment where everyone feels valued. Harassment or discrimination of any kind is not tolerated."
  },
  {
    id: 3,
    title: "Leave Policies",
    content: "Now let's talk about time off. You'll receive 20 days of paid annual leave per year, plus 10 days of sick leave. We also offer maternity and paternity leave, bereavement leave, and other special leaves as needed. To apply for leave, simply use our HR portal or speak with your manager. We encourage you to take your time off - it's important for your wellbeing!"
  },
  {
    id: 4,
    title: "Benefits & Compensation",
    content: "Let's discuss your benefits package. We offer comprehensive health insurance covering medical, dental, and vision. We have a 401k retirement plan with company matching up to 6%. Additional perks include gym membership reimbursement, a learning and development allowance of $1,500 per year, and flexible work options including remote work days. Your HR representative can provide more details."
  },
  {
    id: 5,
    title: "Resources & Support",
    content: "Finally, let me tell you about the resources available to you. Our HR helpdesk is available Monday through Friday for any questions. IT support can help with technical issues - just submit a ticket through the portal. We also have an Employee Assistance Program offering confidential counseling and support services. And remember, you can always use this voice assistant to ask questions about company policies anytime. Thank you for joining us, and welcome aboard!"
  }
];

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const WAIT_TIME_SECONDS = 10;

export default function VoiceAssistantPage() {
  // Mode selection state
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('select');

  // Loading State
  const [isLoading, setIsLoading] = useState(false);
  const [loadingSteps, setLoadingSteps] = useState<LoadingStep[]>(INITIAL_LOADING_STEPS);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [loadingReady, setLoadingReady] = useState(false);

  // UI State
  const [hasStarted, setHasStarted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState<any[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [currentSectionIndex, setCurrentSectionIndex] = useState(-1);
  const [waitTimeRemaining, setWaitTimeRemaining] = useState(0);
  const [isWaitingForQuestion, setIsWaitingForQuestion] = useState(false);
  const [orientationComplete, setOrientationComplete] = useState(false);
  const [textInput, setTextInput] = useState('');

  // Refs for values that need to persist across renders without causing re-renders
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const wakeWordActiveRef = useRef(false);
  const isProcessingRef = useRef(false);
  const hasStartedRef = useRef(false);
  const waitTimerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownRef = useRef<NodeJS.Timeout | null>(null);
  const currentSectionIndexRef = useRef(-1);
  const orientationCompleteRef = useRef(false);
  const handleQuestionRef = useRef<((q: string) => Promise<void>) | undefined>(undefined);
  const currentWaitIdRef = useRef<number>(0); // Unique ID for each wait session

  // Keep refs in sync with state
  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  useEffect(() => {
    hasStartedRef.current = hasStarted;
  }, [hasStarted]);

  useEffect(() => {
    currentSectionIndexRef.current = currentSectionIndex;
  }, [currentSectionIndex]);

  useEffect(() => {
    orientationCompleteRef.current = orientationComplete;
  }, [orientationComplete]);

  // Helper to update a specific loading step
  const updateLoadingStep = useCallback((stepId: string, updates: Partial<LoadingStep>) => {
    setLoadingSteps(prev => prev.map(step =>
      step.id === stepId ? { ...step, ...updates } : step
    ));
  }, []);

  // Loading flow - runs when custom mode is selected
  useEffect(() => {
    if (voiceMode !== 'custom') return;
    if (!isLoading) return;

    const runLoadingFlow = async () => {
      try {
        // Reset loading steps
        setLoadingSteps(INITIAL_LOADING_STEPS);
        setLoadingError(null);
        setLoadingReady(false);

        // Step 1: Connect to server
        updateLoadingStep('connect', { status: 'loading', detail: 'Establishing connection...' });
        await new Promise(r => setTimeout(r, 500)); // Small delay for visual feedback

        const healthCheck = await fetch(`${API_URL}/api/orientation/sections`);
        if (!healthCheck.ok) {
          throw new Error('Failed to connect to server');
        }
        updateLoadingStep('connect', { status: 'complete', detail: 'Connected!' });

        // Step 2: Check microphone access
        updateLoadingStep('mic', { status: 'loading', detail: 'Requesting permission...' });
        await new Promise(r => setTimeout(r, 300));

        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach(track => track.stop()); // Release the stream
          updateLoadingStep('mic', { status: 'complete', detail: 'Microphone ready!' });
        } catch (micError) {
          updateLoadingStep('mic', { status: 'complete', detail: 'Voice input unavailable (using text fallback)' });
        }

        // Step 3: Load orientation data
        updateLoadingStep('data', { status: 'loading', detail: 'Preparing orientation content...' });
        await new Promise(r => setTimeout(r, 400));
        updateLoadingStep('data', { status: 'complete', detail: `${ORIENTATION_SECTIONS.length} sections loaded` });

        // Step 4: Ready
        updateLoadingStep('ready', { status: 'loading', detail: 'Finalizing...' });
        await new Promise(r => setTimeout(r, 500));
        updateLoadingStep('ready', { status: 'complete', detail: 'All systems ready!' });

        // Mark loading as complete
        await new Promise(r => setTimeout(r, 800)); // Small pause to show "Ready" state
        setLoadingReady(true);

        // Transition to main UI after a brief moment
        await new Promise(r => setTimeout(r, 500));
        setIsLoading(false);

      } catch (err: any) {
        console.error('Loading error:', err);
        setLoadingError(err.message || 'Failed to initialize');
        // Mark current loading step as error
        setLoadingSteps(prev => prev.map(step =>
          step.status === 'loading' ? { ...step, status: 'error', detail: err.message } : step
        ));
      }
    };

    runLoadingFlow();
  }, [voiceMode, isLoading, updateLoadingStep]);

  // Add transcript
  const addTranscript = useCallback((message: string, type: 'system' | 'user' | 'assistant' = 'system') => {
    setTranscript(prev => [...prev, `[${type.toUpperCase()}] ${message}`]);
  }, []);

  // Clear timers
  const clearAllTimers = useCallback(() => {
    if (waitTimerRef.current) {
      clearTimeout(waitTimerRef.current);
      waitTimerRef.current = null;
    }
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setWaitTimeRemaining(0);
    setIsWaitingForQuestion(false);
  }, []);

  // Play audio - returns a promise
  const playAudioAsync = useCallback((url: string): Promise<void> => {
    return new Promise((resolve) => {
      setIsPlaying(true);
      clearAllTimers();

      const fullUrl = url.startsWith('http') ? url : `${API_URL}${url}`;
      const audio = new Audio(fullUrl);
      audioRef.current = audio;

      audio.onended = () => {
        setIsPlaying(false);
        audioRef.current = null;
        resolve();
      };

      audio.onerror = () => {
        setIsPlaying(false);
        audioRef.current = null;
        resolve();
      };

      audio.play().catch(() => {
        setIsPlaying(false);
        setError('Click anywhere to enable audio');
        resolve();
      });
    });
  }, [clearAllTimers]);

  // Wait for questions with countdown
  const waitForQuestions = useCallback((): Promise<boolean> => {
    // Generate unique ID for this wait session
    const waitId = ++currentWaitIdRef.current;
    console.log(`🎯 waitForQuestions[${waitId}]: Starting wait, isProcessing:`, isProcessingRef.current);

    return new Promise((resolve) => {
      clearAllTimers();
      setIsWaitingForQuestion(true);
      setWaitTimeRemaining(WAIT_TIME_SECONDS);

      let timeLeft = WAIT_TIME_SECONDS;
      let resolved = false;

      const finishWait = (questionAsked: boolean) => {
        if (resolved) return;
        if (currentWaitIdRef.current !== waitId) {
          console.log(`🎯 waitForQuestions[${waitId}]: Stale wait session, ignoring`);
          return;
        }
        resolved = true;
        console.log(`🎯 waitForQuestions[${waitId}]: Finishing with questionAsked=${questionAsked}`);
        clearAllTimers();
        setIsWaitingForQuestion(false);
        resolve(questionAsked);
      };

      countdownRef.current = setInterval(() => {
        if (resolved || currentWaitIdRef.current !== waitId) return;

        // Pause countdown if processing a question
        if (isProcessingRef.current) {
          return;
        }

        timeLeft--;
        setWaitTimeRemaining(timeLeft);

        if (timeLeft <= 0) {
          console.log(`🎯 waitForQuestions[${waitId}]: Timeout - no question asked`);
          finishWait(false);
        }
      }, 1000);

      // Store resolve function so handleQuestion can call it
      (window as any).__resolveWait = () => {
        console.log(`🎯 waitForQuestions[${waitId}]: Question detected via __resolveWait!`);
        finishWait(true);
      };
    });
  }, [clearAllTimers]);

  // Main orientation flow - runs as async sequence
  // Sections play one after another, Q&A only at the end
  const runOrientationFlow = useCallback(async () => {
    // Process each section - NO Q&A between sections
    for (let i = 0; i < ORIENTATION_SECTIONS.length; i++) {
      // Check if we should stop
      if (!hasStartedRef.current) break;

      const section = ORIENTATION_SECTIONS[i];
      setCurrentSectionIndex(i);
      currentSectionIndexRef.current = i;

      addTranscript(`📚 Section ${i + 1}: ${section.title}`, 'system');

      try {
        setIsProcessing(true);
        isProcessingRef.current = true;

        // Generate TTS for section content
        const response = await fetch(`${API_URL}/api/orientation/speak`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: section.content,
          }),
        });

        const data = await response.json();

        if (data.success) {
          addTranscript(section.content, 'assistant');

          if (data.audioUrl) {
            await playAudioAsync(data.audioUrl);
          }
        }

        setIsProcessing(false);
        isProcessingRef.current = false;

        // Small pause between sections
        await new Promise(r => setTimeout(r, 1000));

        if (i < ORIENTATION_SECTIONS.length - 1) {
          addTranscript('Continuing to next section...', 'system');
        }

      } catch (err: any) {
        console.error('Section error:', err);
        setError(err.message);
        setIsProcessing(false);
        isProcessingRef.current = false;
      }
    }

    // Orientation complete
    setOrientationComplete(true);
    orientationCompleteRef.current = true;
    addTranscript('🎉 Orientation complete!', 'system');

    try {
      // Congratulate and invite final questions
      const completionText = "Congratulations on completing your orientation! You're now ready to start your journey with us. Before we finish, do you have any questions about anything we covered today? Say 'Hello Assistant' followed by your question.";

      const response = await fetch(`${API_URL}/api/orientation/speak`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: completionText,
        }),
      });

      const data = await response.json();
      if (data.success && data.audioUrl) {
        addTranscript(completionText, 'assistant');
        await playAudioAsync(data.audioUrl);
      }

      // Final Q&A loop - keep asking until 20 seconds of no questions
      const FINAL_WAIT_SECONDS = 20;
      let keepAsking = true;

      while (keepAsking && hasStartedRef.current) {
        // Generate unique ID for this final Q&A wait
        const finalWaitId = ++currentWaitIdRef.current;

        // IMPORTANT: Ensure processing state is reset before waiting
        setIsProcessing(false);
        isProcessingRef.current = false;
        setIsListening(false);
        wakeWordActiveRef.current = false;

        console.log(`🎯 Final Q&A[${finalWaitId}]: Starting wait loop`);
        console.log(`🎯 Final Q&A[${finalWaitId}]: isProcessing=${isProcessingRef.current}, hasStarted=${hasStartedRef.current}`);
        addTranscript(`⏱️ Waiting ${FINAL_WAIT_SECONDS} seconds for questions... Say "Hello Assistant" to ask!`, 'system');

        // Wait for question with 20 second timeout
        const questionAsked = await new Promise<boolean>((resolve) => {
          clearAllTimers();
          setIsWaitingForQuestion(true);
          setWaitTimeRemaining(FINAL_WAIT_SECONDS);

          let timeLeft = FINAL_WAIT_SECONDS;
          let resolved = false;

          const finishFinalWait = (asked: boolean) => {
            if (resolved) return;
            if (currentWaitIdRef.current !== finalWaitId) {
              console.log(`🎯 Final Q&A[${finalWaitId}]: Stale session, ignoring`);
              return;
            }
            resolved = true;
            console.log(`🎯 Final Q&A[${finalWaitId}]: Finishing with asked=${asked}`);
            clearAllTimers();
            setIsWaitingForQuestion(false);
            resolve(asked);
          };

          countdownRef.current = setInterval(() => {
            if (resolved || currentWaitIdRef.current !== finalWaitId) return;

            // If currently processing a question, pause the countdown
            if (isProcessingRef.current) {
              return;
            }

            timeLeft--;
            setWaitTimeRemaining(timeLeft);

            if (timeLeft <= 0) {
              console.log(`🎯 Final Q&A[${finalWaitId}]: Countdown finished - no question`);
              finishFinalWait(false);
            }
          }, 1000);

          (window as any).__resolveWait = () => {
            console.log(`🎯 Final Q&A[${finalWaitId}]: Question detected via __resolveWait`);
            finishFinalWait(true);
          };
        });

        console.log('🎯 Final Q&A: Wait finished, questionAsked:', questionAsked);

        if (questionAsked) {
          // Wait for the question to be fully processed
          console.log('🎯 Final Q&A: Question asked, waiting for processing...');
          setIsWaitingForQuestion(false);

          // Wait for handleQuestion to finish processing
          let waitCount = 0;
          while (isProcessingRef.current && waitCount < 300) {
            await new Promise(r => setTimeout(r, 100));
            waitCount++;
          }
          console.log('🎯 Final Q&A: Processing complete, waitCount:', waitCount);

          // Wait for audio answer to finish playing
          await new Promise(r => setTimeout(r, 2000));

          // Check if still active
          if (!hasStartedRef.current) {
            console.log('🎯 Final Q&A: Session ended during processing');
            break;
          }

          // Ask for more questions
          console.log('🎯 Final Q&A: Asking for more questions...');
          const moreText = "Do you have any other questions? I'm here to help!";
          const moreResponse = await fetch(`${API_URL}/api/orientation/speak`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: moreText }),
          });
          const moreData = await moreResponse.json();
          if (moreData.success && moreData.audioUrl) {
            addTranscript(moreText, 'assistant');
            await playAudioAsync(moreData.audioUrl);
          }

          console.log('🎯 Final Q&A: Looping back for more questions...');
          // Loop continues - the while loop will reset state and wait again
        } else {
          // No question in 20 seconds, exit loop
          console.log('🎯 Final Q&A: No questions in 20 seconds, ending session...');
          keepAsking = false;
        }
      }

      // Final check - make sure nothing is processing before goodbye
      console.log('🎯 Final Q&A: Final check before goodbye, isProcessing:', isProcessingRef.current);
      let finalWaitCount = 0;
      while (isProcessingRef.current && finalWaitCount < 300) { // Max 30 seconds
        await new Promise(r => setTimeout(r, 100));
        finalWaitCount++;
      }

      // Final goodbye message - only if still active
      if (!hasStartedRef.current) {
        console.log('🎯 Final Q&A: Session ended, skipping goodbye');
        return;
      }
      console.log('🎯 Final Q&A: Saying goodbye...');
      const goodbyeText = "Thank you for completing your orientation. Welcome to the team! Redirecting you to the main page now.";
      const goodbyeResponse = await fetch(`${API_URL}/api/orientation/speak`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: goodbyeText }),
      });
      const goodbyeData = await goodbyeResponse.json();
      if (goodbyeData.success && goodbyeData.audioUrl) {
        addTranscript(goodbyeText, 'assistant');
        await playAudioAsync(goodbyeData.audioUrl);
      }

      // Stop speech recognition and redirect to main page
      addTranscript('Redirecting to main page...', 'system');
      setHasStarted(false);
      hasStartedRef.current = false;

      // Redirect after a short delay
      setTimeout(() => {
        window.location.href = '/';
      }, 2000);

    } catch (err) {
      console.error('Completion error:', err);
    }
  }, [addTranscript, playAudioAsync, waitForQuestions, clearAllTimers]);

  // Handle user question
  const handleQuestion = useCallback(async (questionText: string) => {
    console.log('🎯 ============ HANDLE QUESTION CALLED ============');
    console.log('🎯 Question text:', questionText);
    console.log('🎯 isProcessingRef.current:', isProcessingRef.current);

    if (isProcessingRef.current) {
      console.log('🎯 Already processing, skipping question:', questionText);
      return;
    }

    if (!questionText || questionText.length < 2) {
      console.log('🎯 Question too short, skipping:', questionText);
      return;
    }

    // Signal that a question was asked (for wait timeout)
    if ((window as any).__resolveWait) {
      console.log('🎯 Resolving wait promise - user asked a question');
      (window as any).__resolveWait();
      (window as any).__resolveWait = null;
    }

    clearAllTimers();
    setIsProcessing(true);
    isProcessingRef.current = true;
    setCurrentQuestion(questionText);
    setAnswer('');
    setSources([]);
    setError(null);
    wakeWordActiveRef.current = false;
    setIsListening(false);

    try {
      addTranscript(`Processing: "${questionText}"`, 'system');

      const requestBody = {
        isVoice: false,
        questionText,
        sessionId: 'voice-orientation',
        employeeId: 'user',
      };
      console.log('🎯 Sending request to:', `${API_URL}/api/orientation/ask`);
      console.log('🎯 Request body:', JSON.stringify(requestBody, null, 2));

      const response = await fetch(`${API_URL}/api/orientation/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      console.log('🎯 Response status:', response.status);

      if (!response.ok) throw new Error(`Server error: ${response.status}`);

      const data = await response.json();
      console.log('🎯 Backend response:', JSON.stringify(data, null, 2));

      if (data.success) {
        console.log('🎯 Answer received:', data.answer?.substring(0, 100) + '...');
        console.log('🎯 Sources:', data.sources);
        console.log('🎯 Audio URL:', data.audioUrl);

        setAnswer(data.answer);
        setSources(data.sources || []);
        addTranscript(data.answer, 'assistant');

        if (data.audioUrl) {
          console.log('🎯 Playing audio response...');
          await playAudioAsync(data.audioUrl);
          console.log('🎯 Audio finished playing');
        }
      } else {
        throw new Error(data.error || 'Failed to get answer');
      }
    } catch (err: any) {
      console.error('🎯 Error handling question:', err);
      setError(err.message);
      addTranscript(`Error: ${err.message}`, 'system');
    } finally {
      setIsProcessing(false);
      isProcessingRef.current = false;
      console.log('🎯 ============ QUESTION HANDLING COMPLETE ============');
    }
  }, [addTranscript, playAudioAsync, clearAllTimers]);

  // Keep handleQuestion ref updated
  useEffect(() => {
    handleQuestionRef.current = handleQuestion;
  }, [handleQuestion]);

  // Speech recognition - only depends on hasStarted to avoid re-initialization
  useEffect(() => {
    if (typeof window === 'undefined' || !hasStarted) return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Speech recognition not supported. Use Chrome or Edge.');
      return;
    }

    console.log('🎤 Initializing speech recognition...');

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true; // Enable interim results for better responsiveness
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;

    // Track last processed transcript to avoid duplicates
    let lastProcessedTranscript = '';
    let interimTranscript = '';

    recognition.onresult = (event: any) => {
      // Build final and interim transcripts
      let finalTranscript = '';
      interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalTranscript += result[0].transcript;
        } else {
          interimTranscript += result[0].transcript;
        }
      }

      // Only process final transcripts
      if (!finalTranscript) {
        // Show interim results in console for debugging
        if (interimTranscript) {
          console.log('🎤 [interim]:', interimTranscript.toLowerCase().trim());
        }
        return;
      }

      const text = finalTranscript.toLowerCase().trim();

      // Avoid processing the same transcript twice
      if (text === lastProcessedTranscript || text.length < 2) {
        return;
      }
      lastProcessedTranscript = text;

      console.log('🎤 ============ FINAL TRANSCRIPT ============');
      console.log('🎤 Heard:', text);
      console.log('🎤 Wake word active:', wakeWordActiveRef.current);
      console.log('🎤 Is processing:', isProcessingRef.current);
      console.log('🎤 Is playing:', audioRef.current !== null);

      if (isProcessingRef.current) {
        console.log('🎤 Skipping - currently processing');
        return;
      }

      // More flexible wake word detection
      const wakeWords = [
        'hello assistant', 'hello assistance', 'hey assistant', 'hi assistant',
        'ok assistant', 'assistant', 'hey there', 'hello there'
      ];
      let detectedWakeWord: string | null = null;

      for (const ww of wakeWords) {
        if (text.includes(ww)) {
          detectedWakeWord = ww;
          break;
        }
      }

      if (detectedWakeWord) {
        console.log('🎤 Wake word detected:', detectedWakeWord);

        // Stop any playing audio
        if (audioRef.current) {
          console.log('🎤 Stopping current audio playback');
          audioRef.current.pause();
          audioRef.current = null;
          setIsPlaying(false);
        }

        // Clear any waiting timers
        if (waitTimerRef.current) {
          clearTimeout(waitTimerRef.current);
          waitTimerRef.current = null;
        }
        if (countdownRef.current) {
          clearInterval(countdownRef.current);
          countdownRef.current = null;
        }
        setWaitTimeRemaining(0);
        setIsWaitingForQuestion(false);

        // Extract the question part after the wake word
        const questionPart = text.split(detectedWakeWord).pop()?.trim() || '';

        if (questionPart && questionPart.length > 3) {
          console.log('🎤 Question detected with wake word:', questionPart);
          setTranscript(prev => [...prev, `[USER] You asked: "${questionPart}"`]);
          if (handleQuestionRef.current) {
            console.log('🎤 Calling handleQuestion with:', questionPart);
            handleQuestionRef.current(questionPart);
          } else {
            console.error('🎤 ERROR: handleQuestionRef.current is null!');
          }
        } else {
          console.log('🎤 Wake word only - activating listening mode...');
          wakeWordActiveRef.current = true;
          setIsListening(true);
          setTranscript(prev => [...prev, `[SYSTEM] I'm listening... What would you like to know?`]);
        }
      } else if (wakeWordActiveRef.current) {
        // We're in listening mode after wake word
        console.log('🎤 Question captured after wake word:', text);
        wakeWordActiveRef.current = false;
        setIsListening(false);
        setTranscript(prev => [...prev, `[USER] You asked: "${text}"`]);
        if (handleQuestionRef.current) {
          console.log('🎤 Calling handleQuestion with:', text);
          handleQuestionRef.current(text);
        } else {
          console.error('🎤 ERROR: handleQuestionRef.current is null!');
        }
      } else {
        console.log('🎤 Ignored - no wake word detected and not in listening mode');
        console.log('🎤 (Say "Hello Assistant" followed by your question)');
      }
    };

    recognition.onerror = (event: any) => {
      // Common errors that can be safely ignored or auto-recovered
      const ignorableErrors = ['no-speech', 'aborted'];
      const recoverableErrors = ['network', 'audio-capture', 'not-allowed'];

      if (ignorableErrors.includes(event.error)) {
        // Silently ignore these
        return;
      }

      if (recoverableErrors.includes(event.error)) {
        console.warn('🎤 Speech recognition recoverable error:', event.error);
        // Will auto-restart via onend handler
        return;
      }

      console.error('🎤 Speech recognition error:', event.error);
    };

    recognition.onend = () => {
      // Only restart if session is still active
      if (!hasStartedRef.current) {
        console.log('🎤 Recognition ended, session not active - not restarting');
        return;
      }

      // Don't restart while audio is playing (causes network errors)
      if (audioRef.current) {
        console.log('🎤 Recognition ended, audio playing - will restart after audio');
        // Set up a check to restart after audio ends
        const checkAndRestart = () => {
          if (!audioRef.current && hasStartedRef.current) {
            try {
              recognition.start();
              console.log('🎤 Recognition restarted after audio');
            } catch (e) {
              // Already running or other error, ignore
            }
          } else if (hasStartedRef.current) {
            setTimeout(checkAndRestart, 500);
          }
        };
        setTimeout(checkAndRestart, 500);
        return;
      }

      console.log('🎤 Recognition ended, restarting...');
      setTimeout(() => {
        if (hasStartedRef.current) {
          try {
            recognition.start();
            console.log('🎤 Recognition restarted successfully');
          } catch (e) {
            // Might already be running, that's okay
            if ((e as Error).message?.includes('already started')) {
              console.log('🎤 Recognition already running');
            } else {
              console.error('🎤 Failed to restart recognition:', e);
            }
          }
        }
      }, 200);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      console.log('🎤 Speech recognition started successfully');
    } catch (e) {
      console.error('🎤 Failed to start recognition:', e);
    }

    return () => {
      console.log('🎤 Cleaning up speech recognition');
      try { recognitionRef.current?.stop(); } catch (e) {}
      // Clear timers on cleanup
      if (waitTimerRef.current) clearTimeout(waitTimerRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [hasStarted]); // Only depend on hasStarted to avoid re-initialization

  // Start orientation
  const handleStart = async () => {
    setHasStarted(true);
    hasStartedRef.current = true;
    setError(null);

    try {
      addTranscript('Starting orientation...', 'system');

      const response = await fetch(`${API_URL}/api/orientation/welcome`);
      if (!response.ok) throw new Error('Backend not responding');

      const data = await response.json();

      if (data.success) {
        addTranscript(data.text, 'assistant');
        await playAudioAsync(data.audioUrl);

        // Start the orientation flow
        runOrientationFlow();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to start');
      addTranscript('Failed to connect to backend.', 'system');
    }
  };

  // Status
  const getStatus = () => {
    if (isProcessing) return { text: 'Processing...', color: 'bg-yellow-500', animate: true };
    if (isPlaying) return { text: 'Speaking...', color: 'bg-blue-500', animate: true };
    if (isListening) return { text: 'Listening...', color: 'bg-green-500', animate: true };
    if (isWaitingForQuestion) return { text: `Waiting (${waitTimeRemaining}s)...`, color: 'bg-orange-500', animate: true };
    if (orientationComplete) return { text: 'Complete!', color: 'bg-green-500', animate: false };
    if (hasStarted) return { text: 'Ready', color: 'bg-green-500', animate: false };
    return { text: 'Not Started', color: 'bg-gray-400', animate: false };
  };

  const status = getStatus();
  const currentSection = currentSectionIndex >= 0 ? ORIENTATION_SECTIONS[currentSectionIndex] : null;
  const progress = currentSectionIndex >= 0 ? ((currentSectionIndex + 1) / ORIENTATION_SECTIONS.length) * 100 : 0;

  // Handle mode selection
  const handleSelectMode = (mode: 'custom' | 'realtime') => {
    setVoiceMode(mode);
    if (mode === 'custom') {
      setIsLoading(true);
    }
  };

  // Handle back to mode selection
  const handleBackToModeSelect = () => {
    setVoiceMode('select');
    setIsLoading(false);
    setHasStarted(false);
    setLoadingSteps(INITIAL_LOADING_STEPS);
    setLoadingReady(false);
    setLoadingError(null);
  };

  // Mode Selection Screen
  if (voiceMode === 'select') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="max-w-7xl w-full">
          {/* Header */}
          <div className="text-center mb-8 lg:mb-12">
            <div className="inline-flex items-center justify-center w-20 h-20 lg:w-24 lg:h-24 bg-white/10 rounded-full mb-4 lg:mb-6 backdrop-blur-sm">
              <svg className="w-10 h-10 lg:w-12 lg:h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            <h1 className="text-3xl lg:text-4xl font-bold text-white mb-2 lg:mb-3">Voice HR Assistant</h1>
            <p className="text-lg lg:text-xl text-purple-200">Choose your voice experience</p>
          </div>

          {/* Mode Selection Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-6">
            {/* Custom Orientation Mode */}
            <button
              onClick={() => handleSelectMode('custom')}
              className="group bg-white/10 backdrop-blur-md rounded-2xl p-5 lg:p-6 xl:p-8 border border-white/20 hover:bg-white/20 hover:border-indigo-400/50 transition-all duration-300 text-left flex flex-col h-full"
            >
              <div className="flex items-start gap-3 lg:gap-4 mb-4 lg:mb-6">
                <div className="w-12 h-12 lg:w-14 lg:h-14 xl:w-16 xl:h-16 bg-indigo-500/30 rounded-xl flex-shrink-0 flex items-center justify-center group-hover:bg-indigo-500/50 transition">
                  <svg className="w-6 h-6 lg:w-7 lg:h-7 xl:w-8 xl:h-8 text-indigo-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg lg:text-xl xl:text-2xl font-bold text-white mb-1 lg:mb-2">Guided Orientation</h2>
                  <span className="inline-block px-2 lg:px-3 py-1 bg-indigo-500/30 rounded-full text-indigo-200 text-xs lg:text-sm">Structured Flow</span>
                </div>
              </div>

              <p className="text-gray-300 mb-4 lg:mb-6 leading-relaxed text-sm lg:text-base flex-grow">
                Step-by-step HR orientation with guided sections. Perfect for new employee onboarding with organized content delivery.
              </p>

              <div className="space-y-2 text-xs lg:text-sm text-gray-400">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-indigo-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  {ORIENTATION_SECTIONS.length} structured sections
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-indigo-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Q&A at the end
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-indigo-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Wake word activation
                </div>
              </div>

              <div className="mt-4 lg:mt-6 pt-4 lg:pt-6 border-t border-white/10">
                <span className="text-indigo-300 font-medium group-hover:text-indigo-200 flex items-center gap-2 text-sm lg:text-base">
                  Start Orientation
                  <svg className="w-4 h-4 lg:w-5 lg:h-5 group-hover:translate-x-1 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </span>
              </div>
            </button>

            {/* Real-time Voice Mode */}
            <button
              onClick={() => handleSelectMode('realtime')}
              className="group bg-white/10 backdrop-blur-md rounded-2xl p-5 lg:p-6 xl:p-8 border border-white/20 hover:bg-white/20 hover:border-green-400/50 transition-all duration-300 text-left relative overflow-hidden flex flex-col h-full"
            >
              {/* Premium Badge */}
              <div className="absolute top-3 right-3 lg:top-4 lg:right-4 px-2 lg:px-3 py-1 bg-green-500/30 rounded-full border border-green-400/30">
                <span className="text-green-300 text-[10px] lg:text-xs font-semibold">OpenAI Realtime</span>
              </div>

              <div className="flex items-start gap-3 lg:gap-4 mb-4 lg:mb-6">
                <div className="w-12 h-12 lg:w-14 lg:h-14 xl:w-16 xl:h-16 bg-green-500/30 rounded-xl flex-shrink-0 flex items-center justify-center group-hover:bg-green-500/50 transition">
                  <svg className="w-6 h-6 lg:w-7 lg:h-7 xl:w-8 xl:h-8 text-green-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg lg:text-xl xl:text-2xl font-bold text-white mb-1 lg:mb-2">Real-time Voice</h2>
                  <span className="inline-block px-2 lg:px-3 py-1 bg-green-500/30 rounded-full text-green-200 text-xs lg:text-sm">Sub-second Latency</span>
                </div>
              </div>

              <p className="text-gray-300 mb-4 lg:mb-6 leading-relaxed text-sm lg:text-base flex-grow">
                Natural conversation with OpenAI's Realtime API. Talk freely, interrupt, and get instant responses.
              </p>

              <div className="space-y-2 text-xs lg:text-sm text-gray-400">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Sub-second response
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Natural conversation
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Interruption support
                </div>
              </div>

              <div className="mt-4 lg:mt-6 pt-4 lg:pt-6 border-t border-white/10">
                <span className="text-green-300 font-medium group-hover:text-green-200 flex items-center gap-2 text-sm lg:text-base">
                  Start Real-time Session
                  <svg className="w-4 h-4 lg:w-5 lg:h-5 group-hover:translate-x-1 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </span>
              </div>
              <div className="mt-2 text-xs text-red-400/80">
                ~$4-5 per session
              </div>
            </button>

            {/* Economy Voice Mode - 10x Cheaper */}
            <button
              onClick={() => handleSelectMode('economy')}
              className="group bg-white/10 backdrop-blur-md rounded-2xl p-5 lg:p-6 xl:p-8 border border-white/20 hover:bg-white/20 hover:border-teal-400/50 transition-all duration-300 text-left relative overflow-hidden flex flex-col h-full"
            >
              {/* Recommended Badge */}
              <div className="absolute top-3 right-3 lg:top-4 lg:right-4 px-2 lg:px-3 py-1 bg-teal-500/30 rounded-full border border-teal-400/30">
                <span className="text-teal-300 text-[10px] lg:text-xs font-semibold">10x Cheaper!</span>
              </div>

              <div className="flex items-start gap-3 lg:gap-4 mb-4 lg:mb-6">
                <div className="w-12 h-12 lg:w-14 lg:h-14 xl:w-16 xl:h-16 bg-teal-500/30 rounded-xl flex-shrink-0 flex items-center justify-center group-hover:bg-teal-500/50 transition">
                  <span className="text-2xl lg:text-3xl">💰</span>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg lg:text-xl xl:text-2xl font-bold text-white mb-1 lg:mb-2">Economy Voice</h2>
                  <span className="inline-block px-2 lg:px-3 py-1 bg-teal-500/30 rounded-full text-teal-200 text-xs lg:text-sm">Budget Friendly</span>
                </div>
              </div>

              <p className="text-gray-300 mb-4 lg:mb-6 leading-relaxed text-sm lg:text-base flex-grow">
                Same quality conversation using Whisper + GPT-4o-mini + TTS. Slightly higher latency but 90% cheaper!
              </p>

              <div className="space-y-2 text-xs lg:text-sm text-gray-400">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-teal-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Whisper for transcription
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-teal-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  GPT-4o-mini responses
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-teal-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  ~1-2 sec latency
                </div>
              </div>

              <div className="mt-4 lg:mt-6 pt-4 lg:pt-6 border-t border-white/10">
                <span className="text-teal-300 font-medium group-hover:text-teal-200 flex items-center gap-2 text-sm lg:text-base">
                  Start Economy Session
                  <svg className="w-4 h-4 lg:w-5 lg:h-5 group-hover:translate-x-1 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </span>
              </div>
              <div className="mt-2 text-xs text-teal-400/80">
                ~$0.20-0.50 per session
              </div>
            </button>

            {/* Pari - Autonomous HR Voice Agent */}
            <a
              href="/pari"
              className="group bg-white/10 backdrop-blur-md rounded-2xl p-5 lg:p-6 xl:p-8 border border-white/20 hover:bg-white/20 hover:border-pink-400/50 transition-all duration-300 text-left relative overflow-hidden flex flex-col h-full"
            >
              {/* Premium Badge */}
              <div className="absolute top-3 right-3 lg:top-4 lg:right-4 px-2 lg:px-3 py-1 bg-pink-500/30 rounded-full border border-pink-400/30">
                <span className="text-pink-300 text-[10px] lg:text-xs font-semibold">Autonomous Agent</span>
              </div>

              <div className="flex items-start gap-3 lg:gap-4 mb-4 lg:mb-6">
                <div className="w-12 h-12 lg:w-14 lg:h-14 xl:w-16 xl:h-16 bg-gradient-to-br from-purple-500/40 to-pink-500/40 rounded-xl flex-shrink-0 flex items-center justify-center group-hover:from-purple-500/60 group-hover:to-pink-500/60 transition">
                  <svg className="w-6 h-6 lg:w-7 lg:h-7 xl:w-8 xl:h-8 text-pink-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg lg:text-xl xl:text-2xl font-bold text-white mb-1 lg:mb-2">Pari - HR Assistant</h2>
                  <span className="inline-block px-2 lg:px-3 py-1 bg-pink-500/30 rounded-full text-pink-200 text-xs lg:text-sm">AI Avatar</span>
                </div>
              </div>

              <p className="text-gray-300 mb-4 lg:mb-6 leading-relaxed text-sm lg:text-base flex-grow">
                Meet Pari, your autonomous HR guide with visual avatar, synchronized slides, and RAG-powered Q&A.
              </p>

              <div className="space-y-2 text-xs lg:text-sm text-gray-400">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-pink-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Animated avatar with lip sync
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-pink-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Synchronized slides
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-pink-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Voice interruptions
                </div>
              </div>

              <div className="mt-4 lg:mt-6 pt-4 lg:pt-6 border-t border-white/10">
                <span className="text-pink-300 font-medium group-hover:text-pink-200 flex items-center gap-2 text-sm lg:text-base">
                  Meet Pari
                  <svg className="w-4 h-4 lg:w-5 lg:h-5 group-hover:translate-x-1 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </span>
              </div>
              <div className="mt-2 text-xs text-red-400/80">
                ~$4-5 per session (OpenAI Realtime API)
              </div>
            </a>

            {/* Economy Pari - Same UI but 10x Cheaper */}
            <a
              href="/economy-pari"
              className="group bg-white/10 backdrop-blur-md rounded-2xl p-5 lg:p-6 xl:p-8 border border-white/20 hover:bg-white/20 hover:border-emerald-400/50 transition-all duration-300 text-left relative overflow-hidden flex flex-col h-full"
            >
              {/* Recommended Badge */}
              <div className="absolute top-3 right-3 lg:top-4 lg:right-4 px-2 lg:px-3 py-1 bg-emerald-500/30 rounded-full border border-emerald-400/30">
                <span className="text-emerald-300 text-[10px] lg:text-xs font-semibold">Recommended!</span>
              </div>

              <div className="flex items-start gap-3 lg:gap-4 mb-4 lg:mb-6">
                <div className="w-12 h-12 lg:w-14 lg:h-14 xl:w-16 xl:h-16 bg-gradient-to-br from-emerald-500/40 to-teal-500/40 rounded-xl flex-shrink-0 flex items-center justify-center group-hover:from-emerald-500/60 group-hover:to-teal-500/60 transition">
                  <span className="text-2xl lg:text-3xl">💰</span>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg lg:text-xl xl:text-2xl font-bold text-white mb-1 lg:mb-2">Economy Pari</h2>
                  <span className="inline-block px-2 lg:px-3 py-1 bg-emerald-500/30 rounded-full text-emerald-200 text-xs lg:text-sm">10x Cheaper!</span>
                </div>
              </div>

              <p className="text-gray-300 mb-4 lg:mb-6 leading-relaxed text-sm lg:text-base flex-grow">
                Same Pari experience with avatar, slides, and orientation flow - but using cheaper APIs (Whisper + GPT-4o-mini + TTS).
              </p>

              <div className="space-y-2 text-xs lg:text-sm text-gray-400">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Same avatar & slides UI
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Full HR orientation flow
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Push-to-talk voice input
                </div>
              </div>

              <div className="mt-4 lg:mt-6 pt-4 lg:pt-6 border-t border-white/10">
                <span className="text-emerald-300 font-medium group-hover:text-emerald-200 flex items-center gap-2 text-sm lg:text-base">
                  Try Economy Pari
                  <svg className="w-4 h-4 lg:w-5 lg:h-5 group-hover:translate-x-1 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </span>
              </div>
              <div className="mt-2 text-xs text-emerald-400/80">
                ~$0.20-0.50 per session
              </div>
            </a>
          </div>

          {/* Footer Info */}
          <div className="text-center mt-6 lg:mt-8 text-gray-400 text-sm">
            <p>All modes have access to the HR knowledge base for answering your questions</p>
          </div>
        </div>
      </div>
    );
  }

  // Real-time Voice Agent Mode
  if (voiceMode === 'realtime') {
    return <RealtimeVoiceAgent onBack={handleBackToModeSelect} />;
  }

  // Economy Voice Agent Mode (10x Cheaper)
  if (voiceMode === 'economy') {
    return <EconomyVoiceAgent onBack={handleBackToModeSelect} />;
  }

  // Loading Screen Component (for custom mode)
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-indigo-800 flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-white/10 rounded-full mb-4 backdrop-blur-sm">
              <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-white mb-2">Loading Interactive Session</h1>
            <p className="text-indigo-200">Preparing your HR orientation experience</p>
          </div>

          {/* Loading Steps Card */}
          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 shadow-2xl border border-white/20">
            <h2 className="text-lg font-semibold text-white mb-4">Loading Details</h2>

            <div className="space-y-4">
              {loadingSteps.map((step, index) => (
                <div key={step.id} className="flex items-start gap-3">
                  {/* Status Icon */}
                  <div className="flex-shrink-0 mt-0.5">
                    {step.status === 'pending' && (
                      <div className="w-6 h-6 rounded-full border-2 border-gray-400/50 flex items-center justify-center">
                        <span className="text-gray-400 text-xs font-medium">{index + 1}</span>
                      </div>
                    )}
                    {step.status === 'loading' && (
                      <div className="w-6 h-6 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin"></div>
                    )}
                    {step.status === 'complete' && (
                      <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center">
                        <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    )}
                    {step.status === 'error' && (
                      <div className="w-6 h-6 rounded-full bg-red-500 flex items-center justify-center">
                        <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </div>
                    )}
                  </div>

                  {/* Step Content */}
                  <div className="flex-1 min-w-0">
                    <p className={`font-medium ${
                      step.status === 'complete' ? 'text-green-300' :
                      step.status === 'loading' ? 'text-white' :
                      step.status === 'error' ? 'text-red-300' :
                      'text-gray-400'
                    }`}>
                      {step.label}
                    </p>
                    {step.detail && (
                      <p className={`text-sm mt-0.5 ${
                        step.status === 'error' ? 'text-red-300/80' : 'text-indigo-200/70'
                      }`}>
                        {step.detail}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Progress Bar */}
            <div className="mt-6">
              <div className="flex justify-between text-xs text-indigo-200 mb-1">
                <span>Progress</span>
                <span>{Math.round((loadingSteps.filter(s => s.status === 'complete').length / loadingSteps.length) * 100)}%</span>
              </div>
              <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-2 rounded-full transition-all duration-500 ${loadingReady ? 'bg-green-500' : 'bg-indigo-400'}`}
                  style={{ width: `${(loadingSteps.filter(s => s.status === 'complete').length / loadingSteps.length) * 100}%` }}
                ></div>
              </div>
            </div>

            {/* Ready State */}
            {loadingReady && (
              <div className="mt-4 p-3 bg-green-500/20 rounded-lg border border-green-400/30">
                <div className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="text-green-300 font-medium">Ready to start!</span>
                </div>
              </div>
            )}

            {/* Error State */}
            {loadingError && (
              <div className="mt-4 p-3 bg-red-500/20 rounded-lg border border-red-400/30">
                <p className="text-red-300 text-sm">{loadingError}</p>
                <button
                  onClick={() => window.location.reload()}
                  className="mt-2 text-sm text-red-200 hover:text-white underline"
                >
                  Retry
                </button>
              </div>
            )}
          </div>

          {/* Footer with Back Button */}
          <div className="text-center mt-6">
            <button
              onClick={handleBackToModeSelect}
              className="text-indigo-300/60 hover:text-indigo-200 text-sm flex items-center gap-2 mx-auto transition"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back to mode selection
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-blue-50 to-purple-50 p-6">
      {/* Start Overlay */}
      {!hasStarted && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-12 max-w-lg text-center">
            <div className="text-6xl mb-6">🎙️</div>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Voice HR Orientation</h2>
            <p className="text-gray-600 mb-6 text-lg">
              I'll guide you through {ORIENTATION_SECTIONS.length} sections. Say "Hello Assistant" anytime to ask questions!
            </p>
            <div className="bg-blue-50 rounded-lg p-4 mb-6 text-left">
              <p className="text-blue-800 text-sm font-medium mb-2">What we'll cover:</p>
              <ul className="text-blue-700 text-sm space-y-1">
                {ORIENTATION_SECTIONS.map((s, i) => (
                  <li key={i}>• {s.title}</li>
                ))}
              </ul>
            </div>
            <button
              onClick={handleStart}
              className="w-full bg-indigo-600 text-white py-4 px-8 rounded-lg hover:bg-indigo-700 transition font-semibold text-xl shadow-lg"
            >
              Start Orientation
            </button>
            <p className="text-gray-500 text-sm mt-4">Microphone and speakers required</p>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-xl p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Voice HR Orientation</h1>
              {currentSection && (
                <p className="text-indigo-600 font-medium mt-1">
                  Section {currentSectionIndex + 1}: {currentSection.title}
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full ${status.color} ${status.animate ? 'animate-pulse' : ''}`}></div>
              <span className="text-gray-700 font-medium text-sm">{status.text}</span>
            </div>
          </div>

          {hasStarted && !orientationComplete && (
            <div className="w-full">
              <div className="flex justify-between text-sm text-gray-600 mb-1">
                <span>Progress</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div className="bg-indigo-600 h-3 rounded-full transition-all" style={{ width: `${progress}%` }}></div>
              </div>
            </div>
          )}

          {orientationComplete && (
            <div className="bg-green-50 rounded-lg p-4 border border-green-200">
              <p className="text-green-800 font-medium">✅ Orientation Complete! Feel free to ask any questions.</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl shadow-xl p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Conversation</h2>

              {isWaitingForQuestion && (
                <div className="mb-4 p-4 bg-orange-50 rounded-lg border-2 border-orange-300">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-4 h-4 bg-orange-500 rounded-full animate-pulse"></div>
                      <p className="text-orange-800 font-medium">Say "Hello Assistant" to ask a question</p>
                    </div>
                    <span className="text-orange-600 font-bold text-xl">{waitTimeRemaining}s</span>
                  </div>
                </div>
              )}

              {isListening && (
                <div className="mb-4 p-4 bg-green-50 rounded-lg border-2 border-green-300 animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="w-4 h-4 bg-green-500 rounded-full animate-ping"></div>
                    <p className="text-green-800 font-medium">Listening... Speak your question now!</p>
                  </div>
                </div>
              )}

              {/* Text input for fallback/testing */}
              {hasStarted && (
                <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <p className="text-sm font-semibold text-gray-700 mb-2">Type a question (or say "Hello Assistant"):</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder="What is the leave policy?"
                      className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      disabled={isProcessing}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && textInput.trim() && !isProcessing) {
                          handleQuestion(textInput.trim());
                          setTextInput('');
                        }
                      }}
                    />
                    <button
                      onClick={() => {
                        if (textInput.trim() && !isProcessing) {
                          handleQuestion(textInput.trim());
                          setTextInput('');
                        }
                      }}
                      disabled={isProcessing || !textInput.trim()}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition font-medium"
                    >
                      Ask
                    </button>
                  </div>
                </div>
              )}

              {currentQuestion && (
                <div className="mb-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <p className="text-sm font-semibold text-blue-900 mb-1">Your Question:</p>
                  <p className="text-blue-800">{currentQuestion}</p>
                </div>
              )}

              {answer && (
                <div className="mb-4 p-4 bg-green-50 rounded-lg border border-green-200">
                  <p className="text-sm font-semibold text-green-900 mb-1">Assistant:</p>
                  <p className="text-green-800 leading-relaxed">{answer}</p>
                </div>
              )}

              {sources.length > 0 && (
                <div className="p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                  <p className="text-sm font-semibold text-yellow-900 mb-2">📚 Sources:</p>
                  <ul className="text-yellow-800 text-sm space-y-1">
                    {sources.map((source, idx) => (
                      <li key={idx}>• {source}</li>
                    ))}
                  </ul>
                </div>
              )}

              {isProcessing && (
                <div className="flex items-center justify-center py-4">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                  <span className="ml-3 text-gray-600">Processing...</span>
                </div>
              )}
            </div>

            {/* Sections */}
            <div className="bg-white rounded-2xl shadow-xl p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4">Orientation Sections</h3>
              <div className="space-y-2">
                {ORIENTATION_SECTIONS.map((section, idx) => (
                  <div
                    key={section.id}
                    className={`p-3 rounded-lg flex items-center gap-3 ${
                      idx === currentSectionIndex
                        ? 'bg-indigo-100 border-2 border-indigo-300'
                        : idx < currentSectionIndex
                        ? 'bg-green-50 border border-green-200'
                        : 'bg-gray-50 border border-gray-200'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                      idx === currentSectionIndex
                        ? 'bg-indigo-600 text-white'
                        : idx < currentSectionIndex
                        ? 'bg-green-500 text-white'
                        : 'bg-gray-300 text-gray-600'
                    }`}>
                      {idx < currentSectionIndex ? '✓' : idx + 1}
                    </div>
                    <span className={`font-medium ${idx === currentSectionIndex ? 'text-indigo-900' : 'text-gray-700'}`}>
                      {section.title}
                    </span>
                    {idx === currentSectionIndex && isPlaying && (
                      <span className="ml-auto text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">Speaking...</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-6">
                <p className="text-red-800 font-medium">⚠️ {error}</p>
              </div>
            )}
          </div>

          {/* Transcript */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-xl p-6 sticky top-6">
              <h2 className="text-lg font-bold text-gray-900 mb-4">Activity Log</h2>
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-2">
                {transcript.length === 0 ? (
                  <p className="text-gray-500 text-sm text-center py-8">Click Start to begin</p>
                ) : (
                  transcript.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`p-2 rounded-lg text-xs ${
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
