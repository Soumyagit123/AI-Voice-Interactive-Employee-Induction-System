# 🎙️ Voice Podcast AI - Complete Database Setup Guide

## Table of Contents
1. [Overview](#overview)
2. [Supabase Setup](#supabase-setup)
3. [Enable pgvector Extension](#enable-pgvector-extension)
4. [Prisma Setup](#prisma-setup)
5. [Database Migration](#database-migration)
6. [Seed Sample Data](#seed-sample-data)
7. [Vector Search Setup](#vector-search-setup)
8. [Environment Configuration](#environment-configuration)
9. [Testing the Setup](#testing-the-setup)
10. [Troubleshooting](#troubleshooting)

---

## Overview

This guide will help you set up the complete database infrastructure for the Voice Podcast AI system using:
- **Supabase PostgreSQL** - Main database
- **Prisma ORM** - Type-safe database client
- **pgvector** - Vector embeddings for semantic search (RAG)

**Database Tables (9 total):**
1. `employees` - Employee records
2. `orientation_sessions` - Session management
3. `session_participants` - Many-to-many relationship
4. `orientation_sections` - Content sections
5. `orientation_progress` - Employee progress tracking
6. `orientation_questions` - Q&A records
7. `audio_segments` - Generated audio files
8. `hr_knowledge_documents` - RAG knowledge base with vectors
9. `plugin_registry` - Plugin metadata

---

## Supabase Setup

### Step 1: Create Supabase Project

1. Go to [supabase.com](https://supabase.com/)
2. Click **"New Project"**
3. Configure:
   - **Name**: `voice-podcast-ai`
   - **Database Password**: Create a strong password (save it!)
   - **Region**: Select closest to you
   - **Pricing Plan**: Free tier is sufficient for testing

4. Click **"Create new project"**
5. Wait 2-3 minutes for provisioning

### Step 2: Get Database Credentials

Once project is ready:

1. Go to **Settings** → **Database**
2. Scroll to **Connection string** section
3. You'll need TWO connection strings:

#### Session Mode (Port 5432) - Direct Connection
```
postgresql://postgres.xxxxx:[YOUR-PASSWORD]@aws-0-us-east-1.pooler.supabase.com:5432/postgres
```
- Good for: Development, migrations, schema changes
- Limitations: ~15-20 concurrent connections

#### Transaction Mode (Port 6543) - PgBouncer Pooled
```
postgresql://postgres.xxxxx:[YOUR-PASSWORD]@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true
```
- Good for: Production, high concurrency
- Benefits: ~200+ concurrent connections

**Recommendation:** Use Transaction Mode (6543) for this project.

---

## Enable pgvector Extension

**CRITICAL:** Must be done BEFORE running Prisma migrations.

### Step 1: Open SQL Editor
1. In Supabase Dashboard, go to **SQL Editor**
2. Click **"New Query"**

### Step 2: Enable pgvector
Run this SQL:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### Step 3: Verify Installation
```sql
SELECT * FROM pg_extension WHERE extname = 'vector';
```

You should see a row with `vector` extension.

---

## Prisma Setup

### Step 1: Install Prisma Dependencies

```bash
cd voice-podcast-ai/backend
npm install prisma @prisma/client
npm install -D prisma
```

**Dependencies added:**
- `@prisma/client` - Prisma client for queries
- `prisma` - Prisma CLI for migrations

### Step 2: Verify Prisma Schema

The schema is already created at `backend/prisma/schema.prisma`. Verify it exists:

```bash
ls -la prisma/schema.prisma
```

### Step 3: Configure Environment

Create/update `backend/.env`:

```env
# Database Configuration
DATABASE_URL="postgresql://postgres.xxxxx:[YOUR-PASSWORD]@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true"

# Note: Replace xxxxx with your project ID and [YOUR-PASSWORD] with your actual password
```

**Important:** Use port **6543** (Transaction mode) for better performance.

---

## Database Migration

### Step 1: Generate Prisma Client

```bash
cd backend
npx prisma generate
```

**Expected output:**
```
✔ Generated Prisma Client
```

This creates TypeScript types in `node_modules/.prisma/client`.

### Step 2: Create Initial Migration

```bash
npx prisma migrate dev --name init
```

**What this does:**
1. Reads `prisma/schema.prisma`
2. Creates migration SQL in `prisma/migrations/`
3. Applies migration to your Supabase database
4. Generates Prisma Client

**Expected output:**
```
The following migration(s) have been created and applied from new schema changes:

migrations/
  └─ 20251209000000_init/
    └─ migration.sql

✔ Generated Prisma Client
```

### Step 3: Verify Tables Created

In Supabase Dashboard → **Table Editor**, you should see all 9 tables.

---

## Seed Sample Data

### Step 1: Run Seed Script

The seed data includes:
- 5 sample employees
- 5 orientation sections
- 10 HR knowledge documents
- 3 plugin registry entries

**Run via Supabase SQL Editor:**

1. Open **SQL Editor** in Supabase
2. Open the file `backend/prisma/seeds/01_sample_data.sql`
3. Copy entire contents
4. Paste into SQL Editor
5. Click **"Run"**

**Expected output:**
```
status: Sample data loaded successfully!
employee_count: 5
section_count: 5
knowledge_doc_count: 10
plugin_count: 3
```

### Step 2: Verify Seed Data

```sql
SELECT * FROM employees;
SELECT * FROM orientation_sections ORDER BY section_number;
SELECT * FROM hr_knowledge_documents;
```

---

## Vector Search Setup

### Understanding Vector Search

The `hr_knowledge_documents` table has an `embedding` column of type `vector(1536)`:
- **1536 dimensions** matches OpenAI's `text-embedding-3-small` model
- Used for semantic search (RAG) to answer employee questions
- Requires generating embeddings for each document

### Step 1: Create Vector Search Function

In **Supabase SQL Editor**, run:

```sql
-- Function for vector similarity search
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
  WHERE hr_knowledge_documents.embedding IS NOT NULL
    AND 1 - (hr_knowledge_documents.embedding <=> query_embedding) > match_threshold
  ORDER BY hr_knowledge_documents.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
```

### Step 2: Create Vector Index

For fast similarity search:

```sql
CREATE INDEX IF NOT EXISTS idx_hr_knowledge_embedding
ON hr_knowledge_documents
USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);
```

**Parameters:**
- `ivfflat` - Approximate nearest neighbor algorithm
- `lists = 100` - Number of clusters (good for up to 1M rows)

### Step 3: How Vector Search Works

1. **User asks question:** "What is the PTO policy?"
2. **Generate embedding:** OpenAI converts question to 1536-dimension vector
3. **Search similar docs:** `match_hr_knowledge()` finds documents with similar embeddings
4. **Return context:** Top 3-5 most relevant documents
5. **Generate answer:** OpenAI uses context to answer question

**Example query (after embeddings are generated):**

```sql
-- This will be called by the backend automatically
SELECT * FROM match_hr_knowledge(
  '[0.123, -0.456, ...]'::vector(1536),  -- Query embedding
  0.7,  -- 70% similarity threshold
  3     -- Return top 3 matches
);
```

### Step 4: Generate Embeddings for Seed Data

The backend will automatically generate embeddings when you first start the server. You can also manually trigger embedding generation:

**API Endpoint (will be created):**
```bash
POST http://localhost:3000/api/knowledge/generate-embeddings
```

Or use the backend service directly:
```typescript
import { VectorStoreService } from './core/services/VectorStoreService';
const vectorService = new VectorStoreService();
await vectorService.generateEmbeddingsForAllDocs();
```

---

## Environment Configuration

### Complete .env File

Create `backend/.env` with:

```env
# Server Configuration
NODE_ENV=development
PORT=3000
FRONTEND_URL=http://localhost:3001

# Database Configuration
# Use Transaction mode (port 6543) for better performance
DATABASE_URL="postgresql://postgres.xxxxx:[YOUR-PASSWORD]@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true"

# Direct URL for migrations (Session mode - port 5432)
DIRECT_URL="postgresql://postgres.xxxxx:[YOUR-PASSWORD]@aws-0-us-east-1.pooler.supabase.com:5432/postgres"

# OpenAI Configuration
OPENAI_API_KEY=sk-proj-your-actual-api-key-here
OPENAI_MODEL=gpt-4-turbo
OPENAI_TTS_MODEL=tts-1-hd
OPENAI_TTS_VOICE=alloy
OPENAI_WHISPER_MODEL=whisper-1

# Plugin Configuration
PLUGIN_AUTO_LOAD=true
PLUGIN_CACHE_ENABLED=true

# Audio Configuration
AUDIO_STORAGE_PATH=./storage/audio
TEMP_DIR=./temp

# Session Configuration
DEFAULT_WAIT_DURATION=60
AUTO_PROCEED_ENABLED=true
```

### Environment Variables Explained

| Variable | Purpose | Example |
|----------|---------|---------|
| `DATABASE_URL` | Prisma connection (Transaction mode) | Port 6543 with `?pgbouncer=true` |
| `DIRECT_URL` | Migrations only (Session mode) | Port 5432 without pgbouncer |
| `OPENAI_API_KEY` | OpenAI API access | `sk-proj-...` |
| `OPENAI_MODEL` | LLM model for agents | `gpt-4-turbo` |
| `OPENAI_TTS_MODEL` | Text-to-speech model | `tts-1-hd` |
| `OPENAI_WHISPER_MODEL` | Speech-to-text model | `whisper-1` |

---

## Testing the Setup

### Test 1: Prisma Connection

```bash
cd backend
npx prisma studio
```

**Expected:** Opens Prisma Studio at http://localhost:5555 showing all tables with data.

### Test 2: Query Test

Create `backend/test-db.ts`:

```typescript
import { getPrismaClient } from './src/core/database/prisma-client';

async function testConnection() {
  const prisma = getPrismaClient();

  // Test 1: Count employees
  const employeeCount = await prisma.employees.count();
  console.log('✓ Employees:', employeeCount);

  // Test 2: Get orientation sections
  const sections = await prisma.orientation_sections.findMany({
    orderBy: { section_number: 'asc' }
  });
  console.log('✓ Sections:', sections.length);

  // Test 3: Get knowledge documents
  const docs = await prisma.hr_knowledge_documents.findMany();
  console.log('✓ Knowledge docs:', docs.length);

  await prisma.$disconnect();
}

testConnection();
```

Run:
```bash
npx ts-node test-db.ts
```

**Expected output:**
```
[Prisma] Client initialized for Voice Podcast AI
[Prisma] Connection mode: Transaction (port 6543 - PgBouncer)
✓ Employees: 5
✓ Sections: 5
✓ Knowledge docs: 10
```

### Test 3: Vector Search (After Embeddings Generated)

```sql
-- Test vector search function
SELECT title, similarity
FROM match_hr_knowledge(
  (SELECT embedding FROM hr_knowledge_documents LIMIT 1),
  0.5,
  3
);
```

---

## Troubleshooting

### Issue: "relation does not exist"

**Cause:** Tables not created.

**Solution:**
```bash
npx prisma migrate deploy
```

### Issue: "extension 'vector' does not exist"

**Cause:** pgvector not enabled.

**Solution:**
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

Then reset migrations:
```bash
npx prisma migrate reset
```

### Issue: Prisma Client out of sync

**Symptom:**
```
Prisma Client did not initialize yet
```

**Solution:**
```bash
npx prisma generate
```

### Issue: Connection timeout

**Cause:** Wrong connection string or firewall.

**Solution:**
1. Verify connection string in `.env`
2. Check Supabase project is active
3. Try Direct URL (port 5432) first
4. Test connection:
```bash
psql "postgresql://postgres.xxxxx:password@...supabase.com:5432/postgres"
```

### Issue: Too many connections

**Cause:** Using Session mode (port 5432) with many requests.

**Solution:** Switch to Transaction mode (port 6543):
```env
DATABASE_URL="postgresql://...supabase.com:6543/postgres?pgbouncer=true"
```

### Issue: Migration failed

**Symptom:**
```
Migration failed to apply
```

**Solution:**
```bash
# Reset database (WARNING: Deletes all data)
npx prisma migrate reset

# Or manually delete migrations
rm -rf prisma/migrations
npx prisma migrate dev --name init
```

---

## How Vector Search Works - Technical Deep Dive

### Step-by-Step Flow

**1. Document Ingestion:**
```typescript
// Add HR policy document
const doc = await prisma.hr_knowledge_documents.create({
  data: {
    title: 'Remote Work Policy',
    content: 'Employees can work remotely 2 days per week...',
    category: 'policies'
  }
});

// Generate embedding using OpenAI
const embedding = await openai.embeddings.create({
  model: 'text-embedding-3-small',
  input: doc.content
});

// Update document with embedding
await prisma.$executeRaw`
  UPDATE hr_knowledge_documents
  SET embedding = ${embedding.data[0].embedding}::vector
  WHERE id = ${doc.id}
`;
```

**2. Question Answering:**
```typescript
// User asks: "Can I work from home?"
const question = "Can I work from home?";

// Generate question embedding
const questionEmbedding = await openai.embeddings.create({
  model: 'text-embedding-3-small',
  input: question
});

// Search similar documents
const results = await prisma.$queryRaw`
  SELECT * FROM match_hr_knowledge(
    ${questionEmbedding.data[0].embedding}::vector,
    0.7,
    3
  )
`;

// results = [
//   { title: 'Remote Work Policy', similarity: 0.89, content: '...' },
//   { title: 'Flexible Work Arrangements', similarity: 0.76, content: '...' }
// ]

// Use results as context for GPT-4
const answer = await openai.chat.completions.create({
  model: 'gpt-4-turbo',
  messages: [
    { role: 'system', content: 'Answer based on: ' + results.map(r => r.content).join('\n') },
    { role: 'user', content: question }
  ]
});
```

**3. Cosine Similarity:**
- Embeddings are 1536-dimensional vectors
- `<=>` operator calculates cosine distance
- `1 - distance` = similarity (0 to 1)
- Higher similarity = more relevant document

**4. Index Performance:**
- **Without index:** O(n) - checks every document
- **With IVFFlat index:** O(log n) - clusters similar vectors
- ~10-100x faster for large datasets

---

## Production Checklist

Before going to production:

- [ ] Switch to Transaction mode (port 6543)
- [ ] Set `DATABASE_URL` with `?pgbouncer=true`
- [ ] Generate embeddings for all knowledge documents
- [ ] Create vector index on embeddings
- [ ] Set up database backups in Supabase
- [ ] Configure connection pooling limits
- [ ] Enable Row Level Security (RLS) if needed
- [ ] Set `NODE_ENV=production`
- [ ] Use environment-specific `.env` files

---

## Next Steps

1. **Start Backend:**
```bash
cd backend
npm run dev
```

2. **Test API:**
```bash
curl http://localhost:3000/health
```

3. **Create First Session:**
```bash
curl -X POST http://localhost:3000/api/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "session_date": "2025-01-20",
    "session_time": "10:00 AM",
    "created_by": "admin"
  }'
```

4. **Start Frontend:**
```bash
cd frontend
npm run dev
```

5. **Access Admin Dashboard:**
```
http://localhost:3001/orientation/admin
```

---

## Summary

✅ **What you've set up:**
- Supabase PostgreSQL database
- pgvector extension for semantic search
- Prisma ORM with type-safe queries
- 9 database tables with relationships
- Sample data (5 employees, 5 sections, 10 knowledge docs)
- Vector search function for RAG
- Connection pooling with PgBouncer

✅ **Ready for:**
- Creating orientation sessions
- Employee onboarding
- Voice-based Q&A with RAG
- Real-time session updates
- Audio generation and storage

---

**Need Help?** Check the main `SETUP_GUIDE.md` for complete system setup instructions.
