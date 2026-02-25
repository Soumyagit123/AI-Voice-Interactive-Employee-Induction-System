# 🎙️ Voice Podcast AI - Complete Setup Guide

## Table of Contents
1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Installation](#installation)
4. [Database Setup](#database-setup)
5. [Backend Configuration](#backend-configuration)
6. [Frontend Configuration](#frontend-configuration)
7. [Running the Application](#running-the-application)
8. [Testing](#testing)
9. [Plugin Development](#plugin-development)
10. [Troubleshooting](#troubleshooting)

---

## Overview

Voice Podcast AI is a complete HR employee orientation system featuring:
- **AI Voice Agent**: Presents orientation content using OpenAI TTS
- **Multi-Employee Support**: Greets employees by name from database
- **Interactive Q&A**: Voice and text question handling with RAG
- **Real-time Updates**: WebSocket for live session synchronization
- **Plugin Architecture**: Extensible TTS/STT/Agent/Tool system

### Technology Stack
- **Backend**: Node.js 20, TypeScript, OpenAI Agents SDK, Express 5
- **Frontend**: Next.js 15, React 19, Tailwind CSS
- **Database**: Supabase PostgreSQL with pgvector
- **Build**: ESBuild for fast TypeScript compilation
- **Audio**: OpenAI TTS/Whisper, ffmpeg processing

---

## Prerequisites

### Required Software
1. **Node.js 20+** - [Download](https://nodejs.org/)
2. **npm 10+** - Comes with Node.js
3. **PostgreSQL 15+** - Or use Supabase cloud
4. **ffmpeg** - Audio processing
   - Windows: Download from [ffmpeg.org](https://ffmpeg.org/download.html)
   - macOS: `brew install ffmpeg`
   - Linux: `sudo apt install ffmpeg`
5. **Git** - Version control

### Required Accounts & API Keys
1. **OpenAI API Key** - [Get from OpenAI Platform](https://platform.openai.com/)
2. **Supabase Account** - [Sign up](https://supabase.com/) or use local PostgreSQL

---

## Installation

### 1. Clone or Copy Project
```bash
# If moving to another project, copy the entire voice-podcast-ai folder
cp -r voice-podcast-ai /path/to/destination/
cd /path/to/destination/voice-podcast-ai
```

### 2. Install Backend Dependencies
```bash
cd backend
npm install
```

**Expected dependencies installed:**
- `@openai/agents`: ^0.3.4
- `openai`: ^4.75.0
- `express`: ^5.1.0
- `ws`: ^8.18.0
- `@supabase/supabase-js`: ^2.52.0
- `dotenv`: ^16.5.0
- `fluent-ffmpeg`: ^2.1.3
- And more... (see backend/package.json)

### 3. Install Frontend Dependencies
```bash
cd ../frontend
npm install
```

**Expected dependencies installed:**
- `next`: ^15.0.0
- `react`: ^19.0.0
- `react-dom`: ^19.0.0
- `axios`: ^1.7.0
- `tailwindcss`: ^4.0.0

---

## Database Setup

### Option A: Supabase Cloud (Recommended)

#### Step 1: Create Supabase Project
1. Go to [supabase.com](https://supabase.com/)
2. Click "New Project"
3. Name: `voice-podcast-ai`
4. Set strong database password
5. Select region closest to you
6. Wait for project creation (~2 minutes)

#### Step 2: Enable pgvector Extension
1. In Supabase Dashboard, go to **SQL Editor**
2. Click "New Query"
3. Run:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

#### Step 3: Run Schema Migration
1. Copy contents from `database/schema.sql`
2. Paste into SQL Editor
3. Click "Run"
4. Verify all 9 tables created:
   - employees
   - orientation_sessions
   - session_participants
   - orientation_sections
   - orientation_progress
   - orientation_questions
   - audio_segments
   - hr_knowledge_documents
   - plugin_registry

#### Step 4: Run Helper Functions
1. Copy contents from `database/functions.sql`
2. Paste into SQL Editor
3. Click "Run"
4. Verify functions created:
   - `match_hr_knowledge`
   - `increment_questions_asked`
   - `increment_total_employees`
   - And 5 more...

#### Step 5: Get Supabase Credentials
1. Go to **Project Settings** > **API**
2. Copy:
   - **URL**: `https://your-project.supabase.co`
   - **anon key**: Public anon key
   - **service_role key**: Service role key (keep secret!)

### Option B: Local PostgreSQL

#### Step 1: Install PostgreSQL with pgvector
```bash
# Ubuntu/Debian
sudo apt install postgresql postgresql-contrib
sudo apt install postgresql-15-pgvector

# macOS (Homebrew)
brew install postgresql@15
brew install pgvector
```

#### Step 2: Create Database
```bash
sudo -u postgres psql
CREATE DATABASE voice_podcast_ai;
\c voice_podcast_ai
CREATE EXTENSION vector;
\q
```

#### Step 3: Run Migrations
```bash
psql -U postgres -d voice_podcast_ai -f database/schema.sql
psql -U postgres -d voice_podcast_ai -f database/functions.sql
```

---

## Backend Configuration

### 1. Create Environment File
```bash
cd backend
cp .env.example .env
```

### 2. Configure `.env`
```env
# Server Configuration
NODE_ENV=development
PORT=3000
CORS_ORIGIN=http://localhost:3001

# OpenAI Configuration
OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxx
OPENAI_MODEL=gpt-4-turbo
OPENAI_TTS_MODEL=tts-1-hd
OPENAI_TTS_VOICE=alloy
OPENAI_WHISPER_MODEL=whisper-1

# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key-here

# Or Local PostgreSQL
# DATABASE_URL=postgresql://postgres:password@localhost:5432/voice_podcast_ai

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

### 3. Create Required Directories
```bash
mkdir -p storage/audio
mkdir -p temp
mkdir -p logs
```

### 4. Build Backend
```bash
npm run build
```

**Expected output:**
```
✓ Built in XXXms
✓ dist/app.js created
```

---

## Frontend Configuration

### 1. Create Environment File
```bash
cd ../frontend
cp .env.example .env.local
```

### 2. Configure `.env.local`
```env
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=ws://localhost:3000
```

### 3. Build Frontend (Optional)
```bash
npm run build
```

---

## Running the Application

### Development Mode

#### Terminal 1: Backend
```bash
cd backend
npm run dev
```

**Expected output:**
```
🚀 Starting Voice Podcast AI Backend...
📦 Loading plugins...
  ✓ Loaded: openai-tts (tts)
  ✓ Loaded: openai-whisper (stt)
  ✓ Loaded: orientation-workflow (agents)
✓ 3 plugins loaded successfully
🌐 HTTP Server: http://localhost:3000
🔌 WebSocket Server: ws://localhost:3000/ws
```

#### Terminal 2: Frontend
```bash
cd frontend
npm run dev
```

**Expected output:**
```
  ▲ Next.js 15.0.0
  - Local:        http://localhost:3001
  - Ready in XXXms
```

### Production Mode

#### Backend
```bash
cd backend
npm run build
npm run start:prod
```

#### Frontend
```bash
cd frontend
npm run build
npm start
```

---

## Testing

### 1. Test Backend Health
```bash
curl http://localhost:3000/health/live
```

**Expected response:**
```json
{"status":"ok","timestamp":"2025-12-09T..."}
```

### 2. Test WebSocket Connection
Open browser console at `http://localhost:3001` and run:
```javascript
const ws = new WebSocket('ws://localhost:3000/ws/orientation');
ws.onopen = () => console.log('✅ Connected');
ws.onmessage = (e) => console.log('📨', JSON.parse(e.data));
```

**Expected output:**
```
✅ Connected
📨 {type: 'welcome', message: 'Connected to Voice Podcast AI Orientation', ...}
```

### 3. Test Orientation Flow
1. Open `http://localhost:3001`
2. Click "Start Orientation Demo"
3. Should see session interface
4. WebSocket should connect automatically

### 4. Test Admin Dashboard
1. Open `http://localhost:3001/orientation/admin`
2. Create a new session
3. Start orientation
4. Verify session appears in list

---

## Plugin Development

### Creating a Custom TTS Plugin

#### 1. Create Plugin Directory
```bash
mkdir -p backend/src/plugins/tts/custom-tts
```

#### 2. Create Plugin Implementation
**File: `backend/src/plugins/tts/custom-tts/index.ts`**
```typescript
import { BasePlugin } from '../../../core/plugins/BasePlugin';
import { TTSPlugin, TTSOptions, Voice } from '../../../core/plugins/types';

export default class CustomTTSPlugin extends BasePlugin implements TTSPlugin {
  type: 'tts' = 'tts';

  async initialize(): Promise<void> {
    console.log(`✓ Initialized ${this.name}`);
  }

  async synthesize(text: string, options?: TTSOptions): Promise<Buffer> {
    // Your custom TTS implementation
    // Return audio buffer
    return Buffer.from([]);
  }

  async getVoices(): Promise<Voice[]> {
    return [
      { id: 'voice1', name: 'Voice 1', language: 'en-US', gender: 'female' }
    ];
  }

  estimateCost(text: string): number {
    return text.length * 0.000015; // Example pricing
  }
}
```

#### 3. Create Plugin Manifest
**File: `backend/src/plugins/tts/custom-tts/plugin.json`**
```json
{
  "name": "custom-tts",
  "version": "1.0.0",
  "type": "tts",
  "description": "Custom TTS provider",
  "author": "Your Name",
  "enabled": true,
  "config": {
    "apiKey": "your-api-key"
  }
}
```

#### 4. Plugin Auto-Loads
Restart backend - plugin will auto-load from `plugins/tts/` directory.

### Creating Custom Agent

**File: `backend/src/plugins/agents/custom-agent/index.ts`**
```typescript
import { Agent } from '@openai/agents';
import { BasePlugin } from '../../../core/plugins/BasePlugin';

export default class CustomAgentPlugin extends BasePlugin {
  type: 'agents' = 'agents';

  createAgent() {
    return new Agent({
      name: 'CustomAgent',
      model: 'gpt-4-turbo',
      instructions: 'You are a helpful assistant...',
      tools: [],
    });
  }
}
```

---

## Troubleshooting

### Issue: Backend won't start

**Symptom:**
```
Error: Cannot find module 'dotenv'
```

**Solution:**
```bash
cd backend
npm install dotenv
```

---

### Issue: OpenAI API errors

**Symptom:**
```
Error: 401 Incorrect API key provided
```

**Solution:**
1. Verify API key in `.env`
2. Check key format: `sk-proj-...`
3. Verify billing enabled at OpenAI

---

### Issue: Database connection fails

**Symptom:**
```
Error: connect ECONNREFUSED
```

**Solution:**
1. Check `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in `.env`
2. Verify Supabase project is active
3. Test connection:
```bash
curl https://your-project.supabase.co/rest/v1/
```

---

### Issue: pgvector not found

**Symptom:**
```
Error: extension "vector" does not exist
```

**Solution:**
```sql
-- In Supabase SQL Editor
CREATE EXTENSION IF NOT EXISTS vector;
```

---

### Issue: ffmpeg not found

**Symptom:**
```
Error: ffmpeg not found in PATH
```

**Solution:**
- Windows: Download ffmpeg, add to PATH
- macOS: `brew install ffmpeg`
- Linux: `sudo apt install ffmpeg`

Verify:
```bash
ffmpeg -version
```

---

### Issue: WebSocket connection fails

**Symptom:**
```
WebSocket connection failed
```

**Solution:**
1. Check backend is running on port 3000
2. Verify `NEXT_PUBLIC_WS_URL` in frontend `.env.local`
3. Check firewall/antivirus not blocking WebSocket
4. Test raw connection:
```bash
wscat -c ws://localhost:3000/ws/orientation
```

---

### Issue: Frontend shows "Cannot connect to backend"

**Symptom:**
Red "Backend Disconnected" indicator

**Solution:**
1. Ensure backend is running: `cd backend && npm run dev`
2. Check `NEXT_PUBLIC_API_URL` matches backend port
3. Test health endpoint:
```bash
curl http://localhost:3000/health/live
```

---

## Common Commands Reference

### Backend
```bash
npm run dev          # Development with watch mode
npm run build        # Build with ESBuild
npm run build:check  # TypeScript type checking only
npm run start:prod   # Production mode
npm run lint         # ESLint
npm run format       # Prettier formatting
```

### Frontend
```bash
npm run dev          # Development server
npm run build        # Production build
npm run start        # Production server
npm run lint         # Next.js linting
```

### Database
```bash
# Apply schema
psql -f database/schema.sql

# Apply functions
psql -f database/functions.sql

# Backup database
pg_dump voice_podcast_ai > backup.sql

# Restore database
psql voice_podcast_ai < backup.sql
```

---

## Architecture Overview

```
voice-podcast-ai/
├── backend/
│   ├── src/
│   │   ├── core/
│   │   │   ├── agents/          # OpenAI Agents workflows
│   │   │   ├── plugins/         # Plugin system
│   │   │   └── services/        # Business logic services
│   │   ├── data/
│   │   │   └── repositories/    # Database access layer
│   │   ├── api/
│   │   │   ├── routes/          # Express routes
│   │   │   ├── middleware/      # Express middleware
│   │   │   └── websocket/       # WebSocket gateway
│   │   ├── plugins/
│   │   │   ├── tts/             # TTS plugins
│   │   │   ├── stt/             # STT plugins
│   │   │   ├── agents/          # Agent plugins
│   │   │   └── tools/           # Tool plugins
│   │   └── app.ts               # Main entry point
│   ├── build.config.js          # ESBuild configuration
│   ├── package.json
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── app/                 # Next.js 15 App Router
│   │   ├── components/          # React components
│   │   └── hooks/               # Custom hooks
│   ├── package.json
│   └── .env.local
├── database/
│   ├── schema.sql               # Database schema
│   └── functions.sql            # SQL helper functions
└── docs/
    ├── API.md                   # API documentation
    ├── ARCHITECTURE.md          # System architecture
    └── PLUGIN_GUIDE.md          # Plugin development
```

---

## Next Steps

1. **Populate Knowledge Base**: Add HR policy documents
```bash
curl -X POST http://localhost:3000/api/knowledge \
  -H "Content-Type: application/json" \
  -d '{"title":"Company Handbook","content":"...","category":"policies"}'
```

2. **Create Employees**: Add test employees
```bash
curl -X POST http://localhost:3000/api/employees \
  -H "Content-Type: application/json" \
  -d '{"first_name":"John","last_name":"Doe","email":"john@company.com"}'
```

3. **Create Orientation Sections**: Define content sections
```bash
# Via Supabase SQL Editor or API
INSERT INTO orientation_sections (section_number, section_title, content)
VALUES (1, 'Welcome', 'Welcome to our company...');
```

4. **Test Complete Flow**:
   - Create session in admin dashboard
   - Add participants
   - Start orientation
   - Ask questions via WebSocket
   - Monitor progress

---

## Support & Resources

- **Documentation**: `/docs` folder
- **API Reference**: `/docs/API.md`
- **Plugin Guide**: `/docs/PLUGIN_GUIDE.md`
- **OpenAI Agents SDK**: [docs](https://platform.openai.com/docs/agents)
- **Supabase Docs**: [supabase.com/docs](https://supabase.com/docs)

---

## License

MIT License - See LICENSE file for details

---

**Built with ❤️ using OpenAI Agents SDK, Next.js 15, and Supabase**
