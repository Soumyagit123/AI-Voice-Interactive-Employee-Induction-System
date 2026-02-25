# 🚀 Voice Podcast AI - Quick Start Guide

**Get up and running in 10 minutes!**

---

## Prerequisites

- ✅ Node.js 20+ installed
- ✅ Supabase account (free tier works)
- ✅ OpenAI API key

---

## Step 1: Supabase Setup (3 minutes)

### 1.1 Create Project
1. Go to [supabase.com](https://supabase.com/) → **New Project**
2. Name: `voice-podcast-ai`
3. Choose strong password
4. Click **Create**

### 1.2 Enable pgvector
1. Go to **SQL Editor** → **New Query**
2. Run:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### 1.3 Get Connection String
1. Go to **Settings** → **Database**
2. Copy **Transaction pooling** connection string (port 6543)
3. Format: `postgresql://postgres.xxx:[PASSWORD]@...supabase.com:6543/postgres?pgbouncer=true`

---

## Step 2: Backend Setup (4 minutes)

```bash
cd voice-podcast-ai/backend

# Install dependencies (includes Prisma)
npm install

# Configure environment
cp .env.example .env
```

### Edit `.env`:
```env
# Database - Use YOUR connection string from Step 1.3
DATABASE_URL="postgresql://postgres.xxx:[YOUR-PASSWORD]@...supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres.xxx:[YOUR-PASSWORD]@...supabase.com:5432/postgres"

# OpenAI - Add YOUR API key
OPENAI_API_KEY="sk-proj-your-actual-key-here"

# Server
NODE_ENV=development
PORT=3000
FRONTEND_URL=http://localhost:3001
```

### Run Database Setup:
```bash
# Generate Prisma client
npm run prisma:generate

# Create tables
npm run prisma:deploy

# Load sample data (via Supabase SQL Editor)
# Copy prisma/seeds/01_sample_data.sql
# Paste in Supabase SQL Editor → Run
```

**Or use one command:**
```bash
npm run db:setup
```

---

## Step 3: Frontend Setup (1 minute)

```bash
cd ../frontend

# Install dependencies
npm install

# Configure environment
echo "NEXT_PUBLIC_API_URL=http://localhost:3000" > .env.local
echo "NEXT_PUBLIC_WS_URL=ws://localhost:3000" >> .env.local
```

---

## Step 4: Start Services (1 minute)

### Terminal 1 - Backend:
```bash
cd backend
npm run dev
```

**Expected:**
```
[Prisma] Client initialized for Voice Podcast AI
[Prisma] Connection mode: Transaction (port 6543 - PgBouncer)
📦 Loading plugins...
  ✓ Loaded: openai-tts (tts)
  ✓ Loaded: openai-whisper (stt)
✅ Server started successfully!
🌐 HTTP Server: http://localhost:3000
🔌 WebSocket Server: ws://localhost:3000/ws/orientation
```

### Terminal 2 - Frontend:
```bash
cd frontend
npm run dev
```

**Expected:**
```
▲ Next.js 15.5.7
- Local:        http://localhost:3001
✓ Ready in 16s
```

---

## Step 5: Test the System (1 minute)

### 5.1 Access Admin Dashboard
Open: **http://localhost:3001/orientation/admin**

### 5.2 Create First Session
1. Fill date and time
2. Click **"Create Session"**
3. Session appears in list

### 5.3 View Prisma Studio (Optional)
```bash
cd backend
npm run prisma:studio
```
Opens: **http://localhost:5555** - Browse all data

---

## What's Included

### Sample Data (Already Loaded)
- ✅ **5 Employees**
  - John Doe, Jane Smith, Mike Johnson, Sarah Williams, David Brown
- ✅ **5 Orientation Sections**
  1. Welcome to the Company
  2. Company Policies
  3. Benefits and Compensation
  4. Tools and Systems
  5. Next Steps and Q&A
- ✅ **10 Knowledge Documents** (for RAG)
  - Time Off Policy
  - Health Insurance
  - Remote Work Policy
  - 401k Plan
  - Professional Development
  - And 5 more...

### Available Features
- ✅ Session management
- ✅ Employee onboarding
- ✅ Real-time WebSocket
- ✅ Voice Q&A (text-to-speech)
- ✅ RAG-powered answers
- ✅ Vector search ready

---

## Quick Commands Reference

### Backend
```bash
npm run dev              # Start development server
npm run build            # Build production bundle
npm run prisma:generate  # Generate Prisma client
npm run prisma:migrate   # Create new migration
npm run prisma:studio    # Open Prisma Studio
npm run db:setup         # Full database setup
```

### Frontend
```bash
npm run dev              # Start Next.js dev server
npm run build            # Build for production
```

---

## Testing the Complete Flow

### 1. Create Session
```bash
curl -X POST http://localhost:3000/api/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "session_date": "2025-01-20",
    "session_time": "10:00 AM",
    "created_by": "admin"
  }'
```

### 2. Add Participants
```bash
# Get employee IDs first
curl http://localhost:3000/api/employees

# Add to session (replace IDs)
curl -X POST http://localhost:3000/api/sessions/{session-id}/participants \
  -H "Content-Type: application/json" \
  -d '{"employee_id": "employee-uuid-here"}'
```

### 3. Start Orientation
```bash
curl -X POST http://localhost:3000/api/orientation/start \
  -H "Content-Type: application/json" \
  -d '{"sessionId": "session-uuid-here"}'
```

### 4. Connect WebSocket (Browser Console)
```javascript
const ws = new WebSocket('ws://localhost:3000/ws/orientation');

ws.onopen = () => {
  console.log('✅ Connected');
  ws.send(JSON.stringify({
    type: 'join_session',
    payload: { sessionId: 'your-session-id' }
  }));
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('📨 Received:', data);
};
```

---

## Troubleshooting

### Issue: "Cannot connect to database"
**Solution:** Check `DATABASE_URL` in `.env` matches your Supabase connection string.

### Issue: "Prisma Client not initialized"
**Solution:**
```bash
npm run prisma:generate
```

### Issue: "Tables don't exist"
**Solution:**
```bash
npm run prisma:deploy
```

### Issue: "No sample data"
**Solution:** Run `prisma/seeds/01_sample_data.sql` in Supabase SQL Editor.

### Issue: Frontend can't connect to backend
**Solution:** Verify `NEXT_PUBLIC_API_URL=http://localhost:3000` in `frontend/.env.local`

---

## Next Steps

### 1. Generate Vector Embeddings
For the knowledge base to work with semantic search:

```typescript
// Will be available via API endpoint:
POST http://localhost:3000/api/knowledge/generate-embeddings
```

This uses OpenAI to create embeddings for all HR knowledge documents.

### 2. Customize Content
Edit orientation sections in Prisma Studio or via SQL:
```sql
UPDATE orientation_sections
SET content = 'Your custom content here'
WHERE section_number = 1;
```

### 3. Add More Employees
```sql
INSERT INTO employees (first_name, last_name, full_name, email, department)
VALUES ('Alice', 'Johnson', 'Alice Johnson', 'alice@company.com', 'Engineering');
```

### 4. Add Knowledge Documents
```sql
INSERT INTO hr_knowledge_documents (title, content, category)
VALUES ('Parental Leave Policy', 'We offer 12 weeks...', 'policies');
```

Then generate embeddings via API.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                         Frontend                             │
│  Next.js 15 + React 19 + Tailwind                          │
│  - Admin Dashboard                                           │
│  - Session Player UI                                         │
│  - WebSocket Client                                          │
└──────────────────┬──────────────────────────────────────────┘
                   │ HTTP + WebSocket
┌──────────────────▼──────────────────────────────────────────┐
│                         Backend                              │
│  Node.js + TypeScript + Express                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  OpenAI Agents SDK                                    │  │
│  │  - Greeting Agent                                     │  │
│  │  - Section Presenter                                  │  │
│  │  - Question Handler (RAG)                            │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Plugin System                                        │  │
│  │  - OpenAI TTS (tts-1-hd)                            │  │
│  │  - OpenAI Whisper (speech-to-text)                  │  │
│  │  - Audio Service (ffmpeg)                           │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Prisma ORM                                          │  │
│  │  - Type-safe queries                                 │  │
│  │  - Migrations                                        │  │
│  │  - Connection pooling                                │  │
│  └──────────────────────────────────────────────────────┘  │
└──────────────────┬──────────────────────────────────────────┘
                   │
┌──────────────────▼──────────────────────────────────────────┐
│                    Supabase PostgreSQL                       │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  9 Tables + pgvector Extension                       │  │
│  │  - employees, sessions, progress, questions          │  │
│  │  - hr_knowledge_documents (with vectors)             │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Vector Search Functions                             │  │
│  │  - match_hr_knowledge() - Semantic search           │  │
│  │  - IVFFlat index for fast retrieval                 │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## Resources

- 📖 **Full Setup Guide**: `SETUP_GUIDE.md`
- 🗄️ **Database Guide**: `DATABASE_SETUP_GUIDE.md`
- 📝 **Implementation Details**: `IMPLEMENTATION_GUIDE.md`
- ✅ **Verification Report**: `IMPLEMENTATION_VERIFICATION.md`

---

## Support

**Stuck?** Check the troubleshooting sections in:
- `DATABASE_SETUP_GUIDE.md` (database issues)
- `SETUP_GUIDE.md` (general setup issues)

**Project Location:**
```
/mnt/c/Users/sdash/Desktop/Master-HR-Copilot/HR-Copilot/voice-podcast-ai/
```

---

## Summary

✅ **What You Just Set Up:**
- Supabase PostgreSQL with pgvector
- Prisma ORM with type-safe queries
- Backend API with OpenAI Agents SDK
- Frontend with Next.js 15
- WebSocket for real-time updates
- Sample data with 5 employees and 10 knowledge docs

✅ **Ready to Use:**
- Create orientation sessions
- Add participants
- Start voice-based orientation
- Ask questions with RAG answers
- Track employee progress

**Total Setup Time:** ~10 minutes 🎉

---

**Enjoy building with Voice Podcast AI!**
