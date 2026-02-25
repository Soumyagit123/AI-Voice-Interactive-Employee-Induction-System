-- ============================================
-- STEP 1: Enable pgvector Extension
-- Run this in Supabase SQL Editor FIRST before migrations
-- ============================================

CREATE EXTENSION IF NOT EXISTS vector;

-- Verify installation
SELECT * FROM pg_extension WHERE extname = 'vector';

-- You should see a row with extname = 'vector'
-- If not, pgvector is not available in your Supabase instance
