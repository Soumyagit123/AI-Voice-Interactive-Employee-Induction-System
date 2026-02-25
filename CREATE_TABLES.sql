-- ============================================
-- Voice Podcast AI - Manual Table Creation
-- Run this in Supabase SQL Editor to create all tables
-- ============================================

-- Make sure vector extension is enabled first
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Employees table
CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  full_name VARCHAR(200) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  department VARCHAR(100),
  hire_date DATE,
  status VARCHAR(50) DEFAULT 'pending_orientation',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_email ON employees(email);
CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(status);
CREATE INDEX IF NOT EXISTS idx_employees_department ON employees(department);

-- 2. Orientation sessions
CREATE TABLE IF NOT EXISTS orientation_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_code VARCHAR(20) UNIQUE NOT NULL,
  session_date DATE NOT NULL,
  session_time VARCHAR(10) NOT NULL,
  status VARCHAR(50) DEFAULT 'scheduled',
  is_paused BOOLEAN DEFAULT FALSE,
  pause_reason VARCHAR(100),
  waiting_for_questions BOOLEAN DEFAULT FALSE,
  wait_timer_started_at TIMESTAMPTZ,
  wait_timer_duration INTEGER DEFAULT 60,
  current_section_number INTEGER DEFAULT 0,
  total_employees INTEGER DEFAULT 0,
  questions_asked INTEGER DEFAULT 0,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_orientation_sessions_status ON orientation_sessions(status);
CREATE INDEX IF NOT EXISTS idx_orientation_sessions_date ON orientation_sessions(session_date);
CREATE INDEX IF NOT EXISTS idx_orientation_sessions_code ON orientation_sessions(session_code);

-- 3. Session participants (many-to-many)
CREATE TABLE IF NOT EXISTS session_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES orientation_sessions(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(session_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_session_participants_session ON session_participants(session_id);
CREATE INDEX IF NOT EXISTS idx_session_participants_employee ON session_participants(employee_id);

-- 4. Orientation sections
CREATE TABLE IF NOT EXISTS orientation_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_number INTEGER UNIQUE NOT NULL,
  section_title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  estimated_duration INTEGER DEFAULT 300,
  audio_url VARCHAR(500),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orientation_sections_number ON orientation_sections(section_number);

-- 5. Employee progress tracking
CREATE TABLE IF NOT EXISTS orientation_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES orientation_sessions(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  status VARCHAR(50) DEFAULT 'not_started',
  current_section_number INTEGER DEFAULT 0,
  completion_percentage INTEGER DEFAULT 0,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  UNIQUE(session_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_orientation_progress_session ON orientation_progress(session_id);
CREATE INDEX IF NOT EXISTS idx_orientation_progress_employee ON orientation_progress(employee_id);
CREATE INDEX IF NOT EXISTS idx_orientation_progress_status ON orientation_progress(status);

-- 6. Employee questions
CREATE TABLE IF NOT EXISTS orientation_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES orientation_sessions(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  answer_text TEXT,
  answer_audio_url VARCHAR(500),
  section_number INTEGER,
  status VARCHAR(50) DEFAULT 'pending',
  asked_at TIMESTAMPTZ DEFAULT NOW(),
  answered_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_orientation_questions_session ON orientation_questions(session_id);
CREATE INDEX IF NOT EXISTS idx_orientation_questions_employee ON orientation_questions(employee_id);
CREATE INDEX IF NOT EXISTS idx_orientation_questions_status ON orientation_questions(status);

-- 7. Audio segments
CREATE TABLE IF NOT EXISTS audio_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES orientation_sessions(id) ON DELETE CASCADE,
  section_id UUID REFERENCES orientation_sections(id) ON DELETE SET NULL,
  audio_url VARCHAR(500) NOT NULL,
  duration INTEGER,
  file_size INTEGER,
  segment_type VARCHAR(50) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audio_segments_session ON audio_segments(session_id);
CREATE INDEX IF NOT EXISTS idx_audio_segments_section ON audio_segments(section_id);

-- 8. HR Knowledge documents (with vector embeddings)
CREATE TABLE IF NOT EXISTS hr_knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  embedding vector(1536),
  category VARCHAR(100) NOT NULL,
  subcategory VARCHAR(100),
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hr_knowledge_category ON hr_knowledge_documents(category);

-- Create vector index for fast similarity search
CREATE INDEX IF NOT EXISTS idx_hr_knowledge_embedding
ON hr_knowledge_documents
USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- 9. Plugin registry
CREATE TABLE IF NOT EXISTS plugin_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plugin_name VARCHAR(100) UNIQUE NOT NULL,
  plugin_type VARCHAR(50) NOT NULL,
  plugin_version VARCHAR(20) NOT NULL,
  enabled BOOLEAN DEFAULT TRUE,
  config JSONB,
  last_loaded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_plugin_registry_type ON plugin_registry(plugin_type);
CREATE INDEX IF NOT EXISTS idx_plugin_registry_enabled ON plugin_registry(enabled);

-- ============================================
-- Success message
-- ============================================
SELECT 'All 9 tables created successfully!' AS status;
SELECT
  'employees' AS table_name, COUNT(*) AS count FROM employees
UNION ALL
SELECT 'orientation_sessions', COUNT(*) FROM orientation_sessions
UNION ALL
SELECT 'session_participants', COUNT(*) FROM session_participants
UNION ALL
SELECT 'orientation_sections', COUNT(*) FROM orientation_sections
UNION ALL
SELECT 'orientation_progress', COUNT(*) FROM orientation_progress
UNION ALL
SELECT 'orientation_questions', COUNT(*) FROM orientation_questions
UNION ALL
SELECT 'audio_segments', COUNT(*) FROM audio_segments
UNION ALL
SELECT 'hr_knowledge_documents', COUNT(*) FROM hr_knowledge_documents
UNION ALL
SELECT 'plugin_registry', COUNT(*) FROM plugin_registry;
