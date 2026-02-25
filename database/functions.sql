-- ============================================
-- SQL Helper Functions for Voice Podcast AI
-- ============================================

-- Function: match_hr_knowledge
-- Purpose: Performs vector similarity search on HR knowledge documents
-- Parameters:
--   - query_embedding: The embedding vector of the search query
--   - match_threshold: Minimum similarity score (0-1)
--   - match_count: Maximum number of results to return
-- Returns: List of similar documents with similarity scores
CREATE OR REPLACE FUNCTION match_hr_knowledge(
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  title varchar,
  content text,
  category varchar,
  subcategory varchar,
  metadata jsonb,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    hr_knowledge_documents.id,
    hr_knowledge_documents.title,
    hr_knowledge_documents.content,
    hr_knowledge_documents.category,
    hr_knowledge_documents.subcategory,
    hr_knowledge_documents.metadata,
    1 - (hr_knowledge_documents.embedding <=> query_embedding) AS similarity
  FROM hr_knowledge_documents
  WHERE 1 - (hr_knowledge_documents.embedding <=> query_embedding) > match_threshold
  ORDER BY hr_knowledge_documents.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Function: increment_questions_asked
-- Purpose: Atomically increment the questions_asked counter for a session
-- Parameters:
--   - session_id: UUID of the orientation session
-- Returns: Updated questions_asked count
CREATE OR REPLACE FUNCTION increment_questions_asked(
  session_id uuid
)
RETURNS int
LANGUAGE plpgsql
AS $$
DECLARE
  new_count int;
BEGIN
  UPDATE orientation_sessions
  SET questions_asked = questions_asked + 1
  WHERE id = session_id
  RETURNING questions_asked INTO new_count;

  RETURN new_count;
END;
$$;

-- Function: increment_total_employees
-- Purpose: Atomically increment the total_employees counter for a session
-- Parameters:
--   - session_id: UUID of the orientation session
-- Returns: Updated total_employees count
CREATE OR REPLACE FUNCTION increment_total_employees(
  session_id uuid
)
RETURNS int
LANGUAGE plpgsql
AS $$
DECLARE
  new_count int;
BEGIN
  UPDATE orientation_sessions
  SET total_employees = total_employees + 1
  WHERE id = session_id
  RETURNING total_employees INTO new_count;

  RETURN new_count;
END;
$$;

-- Function: get_session_progress
-- Purpose: Get aggregated progress statistics for a session
-- Parameters:
--   - session_id: UUID of the orientation session
-- Returns: Progress statistics
CREATE OR REPLACE FUNCTION get_session_progress(
  session_id uuid
)
RETURNS TABLE (
  total_participants int,
  completed int,
  in_progress int,
  not_started int,
  completion_percentage float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::int AS total_participants,
    COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
    COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
    COUNT(*) FILTER (WHERE status = 'not_started')::int AS not_started,
    (COUNT(*) FILTER (WHERE status = 'completed')::float / NULLIF(COUNT(*), 0) * 100) AS completion_percentage
  FROM orientation_progress
  WHERE orientation_progress.session_id = get_session_progress.session_id;
END;
$$;

-- Function: get_employee_orientation_status
-- Purpose: Get complete orientation status for an employee
-- Parameters:
--   - employee_id: UUID of the employee
-- Returns: Orientation history and current status
CREATE OR REPLACE FUNCTION get_employee_orientation_status(
  employee_id uuid
)
RETURNS TABLE (
  session_id uuid,
  session_code varchar,
  session_date date,
  status varchar,
  current_section_number int,
  completion_percentage int,
  questions_asked int,
  started_at timestamptz,
  completed_at timestamptz
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    op.session_id,
    os.session_code,
    os.session_date,
    op.status,
    op.current_section_number,
    op.completion_percentage,
    COUNT(oq.id)::int AS questions_asked,
    op.started_at,
    op.completed_at
  FROM orientation_progress op
  JOIN orientation_sessions os ON op.session_id = os.id
  LEFT JOIN orientation_questions oq ON oq.session_id = op.session_id AND oq.employee_id = op.employee_id
  WHERE op.employee_id = get_employee_orientation_status.employee_id
  GROUP BY op.session_id, os.session_code, os.session_date, op.status, op.current_section_number,
           op.completion_percentage, op.started_at, op.completed_at
  ORDER BY op.started_at DESC NULLS LAST;
END;
$$;

-- Function: get_pending_questions
-- Purpose: Get all pending (unanswered) questions for a session
-- Parameters:
--   - session_id: UUID of the orientation session
-- Returns: List of pending questions with employee details
CREATE OR REPLACE FUNCTION get_pending_questions(
  session_id uuid
)
RETURNS TABLE (
  question_id uuid,
  employee_name varchar,
  employee_email varchar,
  question_text text,
  section_number int,
  asked_at timestamptz,
  wait_duration interval
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    oq.id AS question_id,
    e.full_name AS employee_name,
    e.email AS employee_email,
    oq.question_text,
    oq.section_number,
    oq.asked_at,
    NOW() - oq.asked_at AS wait_duration
  FROM orientation_questions oq
  JOIN employees e ON oq.employee_id = e.id
  WHERE oq.session_id = get_pending_questions.session_id
    AND oq.status = 'pending'
  ORDER BY oq.asked_at ASC;
END;
$$;

-- Function: update_section_progress
-- Purpose: Update employee progress when they complete a section
-- Parameters:
--   - employee_id: UUID of the employee
--   - session_id: UUID of the orientation session
--   - section_number: Section number just completed
-- Returns: Updated completion percentage
CREATE OR REPLACE FUNCTION update_section_progress(
  employee_id uuid,
  session_id uuid,
  section_number int
)
RETURNS int
LANGUAGE plpgsql
AS $$
DECLARE
  total_sections int;
  new_percentage int;
BEGIN
  -- Get total number of sections
  SELECT COUNT(*) INTO total_sections
  FROM orientation_sections;

  -- Calculate new percentage
  new_percentage := (section_number::float / total_sections * 100)::int;

  -- Update progress
  UPDATE orientation_progress
  SET
    current_section_number = section_number,
    completion_percentage = new_percentage,
    status = CASE
      WHEN section_number >= total_sections THEN 'completed'
      ELSE 'in_progress'
    END,
    completed_at = CASE
      WHEN section_number >= total_sections THEN NOW()
      ELSE completed_at
    END
  WHERE orientation_progress.employee_id = update_section_progress.employee_id
    AND orientation_progress.session_id = update_section_progress.session_id;

  RETURN new_percentage;
END;
$$;

-- Function: get_knowledge_base_stats
-- Purpose: Get statistics about the knowledge base
-- Returns: Document counts by category and total embeddings
CREATE OR REPLACE FUNCTION get_knowledge_base_stats()
RETURNS TABLE (
  total_documents int,
  total_categories int,
  category varchar,
  document_count int
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT COUNT(*)::int FROM hr_knowledge_documents) AS total_documents,
    (SELECT COUNT(DISTINCT category)::int FROM hr_knowledge_documents) AS total_categories,
    category,
    COUNT(*)::int AS document_count
  FROM hr_knowledge_documents
  GROUP BY category
  ORDER BY document_count DESC;
END;
$$;

-- Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION match_hr_knowledge TO authenticated;
GRANT EXECUTE ON FUNCTION increment_questions_asked TO authenticated;
GRANT EXECUTE ON FUNCTION increment_total_employees TO authenticated;
GRANT EXECUTE ON FUNCTION get_session_progress TO authenticated;
GRANT EXECUTE ON FUNCTION get_employee_orientation_status TO authenticated;
GRANT EXECUTE ON FUNCTION get_pending_questions TO authenticated;
GRANT EXECUTE ON FUNCTION update_section_progress TO authenticated;
GRANT EXECUTE ON FUNCTION get_knowledge_base_stats TO authenticated;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_questions_session_status
  ON orientation_questions(session_id, status);

CREATE INDEX IF NOT EXISTS idx_progress_session_employee
  ON orientation_progress(session_id, employee_id);

CREATE INDEX IF NOT EXISTS idx_progress_status
  ON orientation_progress(status);

CREATE INDEX IF NOT EXISTS idx_sessions_status_date
  ON orientation_sessions(status, session_date);

-- Comments for documentation
COMMENT ON FUNCTION match_hr_knowledge IS 'Performs vector similarity search on HR knowledge base using cosine distance';
COMMENT ON FUNCTION increment_questions_asked IS 'Atomically increments question counter for a session';
COMMENT ON FUNCTION increment_total_employees IS 'Atomically increments employee counter for a session';
COMMENT ON FUNCTION get_session_progress IS 'Returns aggregated progress statistics for a session';
COMMENT ON FUNCTION get_employee_orientation_status IS 'Returns complete orientation history for an employee';
COMMENT ON FUNCTION get_pending_questions IS 'Returns all unanswered questions with wait time';
COMMENT ON FUNCTION update_section_progress IS 'Updates employee progress and calculates completion percentage';
COMMENT ON FUNCTION get_knowledge_base_stats IS 'Returns document counts by category';
