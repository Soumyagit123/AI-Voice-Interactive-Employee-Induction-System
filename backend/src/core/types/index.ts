/**
 * Core type definitions for Voice Podcast AI
 */

export interface Employee {
  id: string;
  employee_id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  department?: string;
  position?: string;
  hire_date: Date;
  status: 'pending_orientation' | 'in_progress' | 'completed';
  created_at: Date;
  updated_at: Date;
}

export interface OrientationSession {
  id: string;
  session_code: string;
  session_date: Date;
  session_time: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  total_employees: number;
  completed_employees: number;
  current_section: number;
  is_paused: boolean;
  pause_reason?: 'question' | 'waiting' | 'manual';
  waiting_for_questions: boolean;
  wait_timer_started_at?: Date;
  wait_timer_duration: number;
  created_by?: string;
  created_at: Date;
  updated_at: Date;
}

export interface SessionParticipant {
  id: string;
  session_id: string;
  employee_id: string;
  joined_at: Date;
  is_online: boolean;
  last_active_at: Date;
  employee?: Employee;
}

export interface OrientationSection {
  id: string;
  section_number: number;
  title: string;
  description?: string;
  content: string;
  audio_url?: string;
  duration_seconds?: number;
  sequence_order: number;
  topics?: string[];
  created_at: Date;
  updated_at: Date;
}

export interface EmployeeProgress {
  id: string;
  session_id: string;
  employee_id: string;
  current_section: number;
  completed_sections: number[];
  last_position_seconds: number;
  questions_asked: number;
  completion_percentage: number;
  status: 'not_started' | 'in_progress' | 'completed';
  started_at?: Date;
  completed_at?: Date;
  updated_at: Date;
}

export interface OrientationQuestion {
  id: string;
  session_id: string;
  employee_id: string;
  section_number: number;
  question_text: string;
  question_audio_url?: string;
  answer_text?: string;
  answer_audio_url?: string;
  asked_at_timestamp?: number;
  status: 'pending' | 'answered';
  created_at: Date;
  answered_at?: Date;
  employee?: Employee;
}

export interface TranscriptEntry {
  id: string;
  session_id: string;
  section_number?: number;
  speaker: string;
  content: string;
  timestamp_seconds: number;
  type: 'narration' | 'question' | 'answer' | 'system';
  created_at: Date;
}

export interface SessionEvent {
  id: string;
  session_id: string;
  event_type: 'section_start' | 'section_end' | 'question_asked' | 'pause' | 'resume';
  event_data?: Record<string, any>;
  triggered_by?: string;
  created_at: Date;
}

// WebSocket event types
export interface WebSocketMessage {
  type: string;
  payload: any;
  timestamp: string;
}

export interface SessionUpdateEvent extends WebSocketMessage {
  type: 'session_update';
  payload: {
    session: OrientationSession;
  };
}

export interface SectionStartEvent extends WebSocketMessage {
  type: 'section_start';
  payload: {
    section: OrientationSection;
    audio_url: string;
  };
}

export interface SectionEndEvent extends WebSocketMessage {
  type: 'section_end';
  payload: {
    section_number: number;
    wait_timer_duration: number;
    message: string;
  };
}

export interface QuestionAskedEvent extends WebSocketMessage {
  type: 'question_asked';
  payload: {
    question: OrientationQuestion;
  };
}

export interface QuestionAnsweredEvent extends WebSocketMessage {
  type: 'question_answered';
  payload: {
    question_id: string;
    answer: string;
    audio_url?: string;
  };
}

export interface SessionPausedEvent extends WebSocketMessage {
  type: 'session_paused';
  payload: {
    reason: string;
    paused_by?: string;
  };
}

export interface SessionResumedEvent extends WebSocketMessage {
  type: 'session_resumed';
  payload: {
    resume_from_seconds: number;
  };
}

export interface TimerUpdateEvent extends WebSocketMessage {
  type: 'timer_update';
  payload: {
    seconds_remaining: number;
  };
}

export interface ProgressUpdateEvent extends WebSocketMessage {
  type: 'progress_update';
  payload: {
    employee_id: string;
    progress: EmployeeProgress;
  };
}

export type OrientationEvent =
  | SessionUpdateEvent
  | SectionStartEvent
  | SectionEndEvent
  | QuestionAskedEvent
  | QuestionAnsweredEvent
  | SessionPausedEvent
  | SessionResumedEvent
  | TimerUpdateEvent
  | ProgressUpdateEvent;
