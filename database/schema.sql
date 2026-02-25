-- ============================================
-- Voice Podcast AI - HR Orientation System
-- Database Schema
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable pgvector extension for vector embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================
-- 1. EMPLOYEES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  full_name VARCHAR(200) GENERATED ALWAYS AS (first_name || ' ' || last_name) STORED,
  department VARCHAR(100),
  position VARCHAR(100),
  hire_date DATE NOT NULL,
  status VARCHAR(20) DEFAULT 'pending_orientation', -- pending_orientation, in_progress, completed
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(status);
CREATE INDEX IF NOT EXISTS idx_employees_hire_date ON employees(hire_date);
CREATE INDEX IF NOT EXISTS idx_employees_email ON employees(email);

-- ============================================
-- 2. ORIENTATION SESSIONS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS orientation_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_code VARCHAR(20) UNIQUE NOT NULL, -- e.g., "ORI-2025-001"
  session_date DATE NOT NULL,
  session_time TIME NOT NULL,
  status VARCHAR(20) DEFAULT 'scheduled', -- scheduled, in_progress, completed, cancelled
  total_employees INTEGER DEFAULT 0,
  completed_employees INTEGER DEFAULT 0,
  current_section INTEGER DEFAULT 0, -- Which section is playing
  is_paused BOOLEAN DEFAULT FALSE,
  pause_reason VARCHAR(50), -- 'question', 'waiting', 'manual'
  waiting_for_questions BOOLEAN DEFAULT FALSE,
  wait_timer_started_at TIMESTAMPTZ,
  wait_timer_duration INTEGER DEFAULT 60, -- seconds
  created_by UUID REFERENCES employees(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_date ON orientation_sessions(session_date);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON orientation_sessions(status);
CREATE INDEX IF NOT EXISTS idx_sessions_code ON orientation_sessions(session_code);

-- ============================================
-- 3. SESSION PARTICIPANTS (Many-to-Many)
-- ============================================
CREATE TABLE IF NOT EXISTS session_participants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES orientation_sessions(id) ON DELETE CASCADE,
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  is_online BOOLEAN DEFAULT FALSE,
  last_active_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(session_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_participants_session ON session_participants(session_id);
CREATE INDEX IF NOT EXISTS idx_participants_employee ON session_participants(employee_id);

-- ============================================
-- 4. ORIENTATION SECTIONS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS orientation_sections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  section_number INTEGER NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  content TEXT NOT NULL, -- Full script content
  audio_url TEXT,
  duration_seconds INTEGER,
  sequence_order INTEGER NOT NULL,
  topics JSONB, -- ["History", "Mission", "Vision"]
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sections_number ON orientation_sections(section_number);
CREATE INDEX IF NOT EXISTS idx_sections_order ON orientation_sections(sequence_order);

-- ============================================
-- 5. EMPLOYEE PROGRESS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS employee_progress (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES orientation_sessions(id) ON DELETE CASCADE,
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  current_section INTEGER DEFAULT 0,
  completed_sections INTEGER[] DEFAULT '{}', -- [1, 2, 3]
  last_position_seconds FLOAT DEFAULT 0, -- Where they paused
  questions_asked INTEGER DEFAULT 0,
  completion_percentage FLOAT DEFAULT 0,
  status VARCHAR(20) DEFAULT 'not_started', -- not_started, in_progress, completed
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(session_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_progress_session ON employee_progress(session_id);
CREATE INDEX IF NOT EXISTS idx_progress_employee ON employee_progress(employee_id);
CREATE INDEX IF NOT EXISTS idx_progress_status ON employee_progress(status);

-- ============================================
-- 6. QUESTIONS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS orientation_questions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES orientation_sessions(id) ON DELETE CASCADE,
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  section_number INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  question_audio_url TEXT, -- If voice question
  answer_text TEXT,
  answer_audio_url TEXT,
  asked_at_timestamp FLOAT, -- Position in audio when asked
  status VARCHAR(20) DEFAULT 'pending', -- pending, answered
  created_at TIMESTAMPTZ DEFAULT NOW(),
  answered_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_questions_session ON orientation_questions(session_id);
CREATE INDEX IF NOT EXISTS idx_questions_employee ON orientation_questions(employee_id);
CREATE INDEX IF NOT EXISTS idx_questions_status ON orientation_questions(status);

-- ============================================
-- 7. HR KNOWLEDGE BASE (with Vector Store)
-- ============================================
CREATE TABLE IF NOT EXISTS hr_knowledge_documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  embedding vector(1536), -- OpenAI text-embedding-3-small
  category VARCHAR(100), -- policies, benefits, procedures, faqs
  subcategory VARCHAR(100),
  source VARCHAR(200), -- Where document came from
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Vector similarity search index
CREATE INDEX IF NOT EXISTS idx_hr_knowledge_embedding
ON hr_knowledge_documents
USING ivfflat (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_hr_knowledge_category ON hr_knowledge_documents(category);
CREATE INDEX IF NOT EXISTS idx_hr_knowledge_title ON hr_knowledge_documents(title);

-- ============================================
-- 8. ORIENTATION TRANSCRIPT TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS orientation_transcript (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES orientation_sessions(id) ON DELETE CASCADE,
  section_number INTEGER,
  speaker VARCHAR(50), -- 'AI Host', 'Employee Name', 'System'
  content TEXT NOT NULL,
  timestamp_seconds FLOAT NOT NULL,
  type VARCHAR(20), -- 'narration', 'question', 'answer', 'system'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transcript_session ON orientation_transcript(session_id);
CREATE INDEX IF NOT EXISTS idx_transcript_timestamp ON orientation_transcript(timestamp_seconds);

-- ============================================
-- 9. SESSION EVENTS LOG
-- ============================================
CREATE TABLE IF NOT EXISTS session_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES orientation_sessions(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL, -- 'section_start', 'section_end', 'question_asked', 'pause', 'resume'
  event_data JSONB,
  triggered_by UUID REFERENCES employees(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_session ON session_events(session_id);
CREATE INDEX IF NOT EXISTS idx_events_type ON session_events(event_type);
CREATE INDEX IF NOT EXISTS idx_events_created ON session_events(created_at);

-- ============================================
-- TRIGGERS FOR UPDATED_AT
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
   NEW.updated_at = NOW();
   RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_employees_updated_at BEFORE UPDATE ON employees
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sessions_updated_at BEFORE UPDATE ON orientation_sessions
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sections_updated_at BEFORE UPDATE ON orientation_sections
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_progress_updated_at BEFORE UPDATE ON employee_progress
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_knowledge_updated_at BEFORE UPDATE ON hr_knowledge_documents
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- INITIAL DATA - ORIENTATION SECTIONS
-- ============================================

INSERT INTO orientation_sections (section_number, title, description, content, sequence_order, topics)
VALUES
(
  1,
  'Welcome & Company Overview',
  'Introduction to the company, history, mission, and vision',
  'Welcome to our company! Let''s start with our story. Our company was founded with a clear mission to revolutionize the workplace. Today, we''re proud to be a leading innovator in our industry. Our mission is to empower people through technology, and our vision is to create a world where work is meaningful, productive, and enjoyable for everyone.',
  1,
  '["History", "Mission", "Vision", "Leadership"]'::jsonb
),
(
  2,
  'Policies & Guidelines',
  'Company policies, code of conduct, and workplace guidelines',
  'Now let''s discuss our workplace policies. We believe in creating a professional, inclusive, and respectful environment. Our code of conduct outlines expected behaviors, our work hours policy provides flexibility while ensuring collaboration, and our communication guidelines help us stay connected and productive.',
  2,
  '["Code of Conduct", "Work Hours", "Dress Code", "Communication", "Safety"]'::jsonb
),
(
  3,
  'Benefits & Compensation',
  'Employee benefits, compensation structure, and perks',
  'Let''s talk about your benefits package. We offer comprehensive health insurance for you and your family, competitive salary structure with performance-based bonuses, generous leave policy including annual leave, sick leave, and personal days, retirement planning options, and learning and development budget for your professional growth.',
  3,
  '["Health Insurance", "Salary Structure", "Leave Policy", "Retirement Plans", "Perks", "L&D Budget"]'::jsonb
),
(
  4,
  'Culture & Values',
  'Company culture, core values, and team structure',
  'Our culture is built on core values of innovation, collaboration, integrity, and customer focus. We work in cross-functional teams that encourage creativity and knowledge sharing. We use modern collaboration tools to stay connected, whether you''re in the office or working remotely.',
  4,
  '["Core Values", "Team Structure", "Collaboration Tools", "Work Environment"]'::jsonb
),
(
  5,
  'Next Steps & Resources',
  'First week plan, key contacts, and available resources',
  'As we wrap up, let''s talk about your next steps. In your first week, you''ll meet with your manager for goal setting, complete your IT setup, and attend team introductions. Your key contacts include your direct manager, HR representative, and IT support. All resources including employee handbook, tool access guides, and FAQs are available on our internal portal.',
  5,
  '["First Week Plan", "Key Contacts", "Tools Access", "Resources", "FAQs"]'::jsonb
);

-- ============================================
-- SAMPLE KNOWLEDGE BASE DOCUMENTS
-- ============================================

INSERT INTO hr_knowledge_documents (title, content, category, subcategory, source)
VALUES
(
  'Remote Work Policy',
  'Our flexible hybrid work policy allows employees to work remotely up to 3 days per week. Team days are on Tuesdays and Thursdays for in-person collaboration. Coordinate specific days with your manager during your first week. Remote work requires stable internet connection, dedicated workspace, and availability during core hours 10 AM - 3 PM.',
  'policies',
  'work_arrangement',
  'HR Policy Manual'
),
(
  'Dress Code Policy',
  'We maintain a business casual dress code. No need for formal suits, but please wear neat, professional attire. Fridays are casual dress days. For client meetings, business professional attire is preferred. Examples: business casual includes slacks, khakis, collared shirts, blouses; casual includes jeans (no rips), polo shirts, casual dresses.',
  'policies',
  'workplace_conduct',
  'HR Policy Manual'
),
(
  'Expense Reimbursement Process',
  'Submit expense reimbursements through our expense portal within 30 days. Required documents: itemized receipts, business purpose, manager approval. Categories: travel, meals, equipment, professional development. Processing time: 7-10 business days. Contact finance@company.com for questions.',
  'procedures',
  'finance',
  'Finance Department'
),
(
  'Performance Review Process',
  'Annual performance reviews occur in December. Mid-year check-ins in June. Process: self-assessment, manager evaluation, goal setting meeting, development plan. Reviews consider: goal achievement, core values alignment, skills growth, team contribution. Results influence compensation adjustments and promotion decisions.',
  'procedures',
  'performance',
  'HR Department'
),
(
  'Leave Policy Details',
  'Annual Leave: 20 days per year, accrued monthly. Sick Leave: 10 days per year, no carryover. Casual Leave: 5 days per year. Parental Leave: 12 weeks paid. Apply through HR portal with 2 weeks notice (except sick leave). Manager approval required. Unused annual leave can be carried over up to 5 days.',
  'benefits',
  'time_off',
  'HR Policy Manual'
);

COMMENT ON DATABASE CURRENT_DATABASE IS 'Voice Podcast AI - HR Orientation System Database';
