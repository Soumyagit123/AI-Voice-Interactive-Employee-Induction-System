import { useState, useRef, useCallback, useEffect } from 'react';

export interface Section {
  id: string;
  section_number: number;
  section_title: string;
  content: string;
  audio_url?: string;
  duration?: number;
}

export interface Question {
  id: string;
  employee_id: string;
  question_text: string;
  answer_text?: string;
  answer_audio_url?: string;
  status: 'pending' | 'answered';
  asked_at: string;
}

export interface OrientationPlayerState {
  currentSection: Section | null;
  currentSectionIndex: number;
  isPlaying: boolean;
  isPaused: boolean;
  isWaitingForQuestions: boolean;
  waitTimeRemaining: number;
  questions: Question[];
  progress: number; // 0-100
}

export interface UseOrientationPlayerOptions {
  sessionId: string;
  sections: Section[];
  onSectionComplete?: (sectionNumber: number) => void;
  onOrientationComplete?: () => void;
}

export function useOrientationPlayer(options: UseOrientationPlayerOptions) {
  const { sessionId, sections, onSectionComplete, onOrientationComplete } = options;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waitTimerRef = useRef<NodeJS.Timeout | null>(null);

  const [state, setState] = useState<OrientationPlayerState>({
    currentSection: sections[0] || null,
    currentSectionIndex: 0,
    isPlaying: false,
    isPaused: false,
    isWaitingForQuestions: false,
    waitTimeRemaining: 0,
    questions: [],
    progress: 0,
  });

  // Initialize audio element
  useEffect(() => {
    audioRef.current = new Audio();

    audioRef.current.onended = () => {
      handleSectionEnd();
    };

    audioRef.current.ontimeupdate = () => {
      if (audioRef.current && audioRef.current.duration) {
        const progress = (audioRef.current.currentTime / audioRef.current.duration) * 100;
        setState((prev) => ({ ...prev, progress }));
      }
    };

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (waitTimerRef.current) {
        clearInterval(waitTimerRef.current);
      }
    };
  }, []);

  const handleSectionEnd = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isPlaying: false,
      isWaitingForQuestions: true,
      waitTimeRemaining: 60,
    }));

    onSectionComplete?.(state.currentSectionIndex + 1);

    // Start 60-second wait timer
    let timeLeft = 60;
    waitTimerRef.current = setInterval(() => {
      timeLeft -= 1;
      setState((prev) => ({ ...prev, waitTimeRemaining: timeLeft }));

      if (timeLeft <= 0) {
        if (waitTimerRef.current) {
          clearInterval(waitTimerRef.current);
        }
        proceedToNextSection();
      }
    }, 1000);
  }, [state.currentSectionIndex, onSectionComplete]);

  const proceedToNextSection = useCallback(() => {
    const nextIndex = state.currentSectionIndex + 1;

    if (nextIndex >= sections.length) {
      // Orientation complete
      setState((prev) => ({
        ...prev,
        isPlaying: false,
        isWaitingForQuestions: false,
        currentSection: null,
      }));
      onOrientationComplete?.();
      return;
    }

    const nextSection = sections[nextIndex];
    setState((prev) => ({
      ...prev,
      currentSection: nextSection,
      currentSectionIndex: nextIndex,
      isWaitingForQuestions: false,
      waitTimeRemaining: 0,
      progress: 0,
    }));

    // Auto-play next section
    playSection(nextSection);
  }, [state.currentSectionIndex, sections, onOrientationComplete]);

  const playSection = useCallback((section: Section) => {
    if (!audioRef.current || !section.audio_url) return;

    audioRef.current.src = section.audio_url;
    audioRef.current.play();
    setState((prev) => ({ ...prev, isPlaying: true, isPaused: false }));
  }, []);

  const play = useCallback(() => {
    if (!audioRef.current || !state.currentSection) return;

    if (audioRef.current.paused) {
      audioRef.current.play();
      setState((prev) => ({ ...prev, isPlaying: true, isPaused: false }));
    }
  }, [state.currentSection]);

  const pause = useCallback(() => {
    if (!audioRef.current) return;

    audioRef.current.pause();
    setState((prev) => ({ ...prev, isPlaying: false, isPaused: true }));
  }, []);

  const seek = useCallback((time: number) => {
    if (!audioRef.current) return;

    audioRef.current.currentTime = time;
  }, []);

  const skipWaitTimer = useCallback(() => {
    if (waitTimerRef.current) {
      clearInterval(waitTimerRef.current);
      waitTimerRef.current = null;
    }
    proceedToNextSection();
  }, [proceedToNextSection]);

  const addQuestion = useCallback((question: Question) => {
    setState((prev) => ({
      ...prev,
      questions: [...prev.questions, question],
    }));

    // Pause playback when question is asked
    pause();

    // Stop wait timer
    if (waitTimerRef.current) {
      clearInterval(waitTimerRef.current);
      waitTimerRef.current = null;
    }
  }, [pause]);

  const answerQuestion = useCallback((questionId: string, answer: Question) => {
    setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === questionId ? { ...q, ...answer } : q
      ),
    }));
  }, []);

  const resumeAfterQuestion = useCallback(() => {
    // Resume playback after question is answered
    play();
  }, [play]);

  const start = useCallback(() => {
    if (state.currentSection) {
      playSection(state.currentSection);
    }
  }, [state.currentSection, playSection]);

  return {
    state,
    actions: {
      start,
      play,
      pause,
      seek,
      skipWaitTimer,
      addQuestion,
      answerQuestion,
      resumeAfterQuestion,
      proceedToNextSection,
    },
    audioRef,
  };
}
