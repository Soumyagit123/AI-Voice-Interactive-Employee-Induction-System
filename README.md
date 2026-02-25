# AI Interactive Employee Induction System

An intelligent, interactive AI-powered induction system for new employee onboarding using OpenAI's platform.

## Overview

This system provides an engaging, voice-based orientation experience where:
- AI host greets multiple employees by name from database
- Presents company information in structured sections
- Allows employees to ask questions anytime (voice or text)
- Pauses for Q&A after each section with 1-minute wait timer
- Answers questions from HR knowledge base using RAG
- Tracks progress for each employee individually

## Features

✅ **Multi-Employee Support** - Fetch and greet employees from database
✅ **Interactive Voice Narration** - Professional AI voice using OpenAI TTS
✅ **Real-time Q&A** - Voice or text questions anytime
✅ **Knowledge Base Integration** - RAG-powered answers from HR documents
✅ **Section-End Q&A** - Structured pauses after each section
✅ **1-Minute Wait Timer** - Auto-proceed if no questions
✅ **Progress Tracking** - Monitor completion per employee
✅ **WebSocket Real-time** - Live updates for all participants
✅ **Admin Dashboard** - Monitor sessions and progress

## Tech Stack

### Backend
- Node.js 20+ with TypeScript
- Express.js for REST API
- OpenAI Agents SDK for orchestration
- OpenAI APIs (GPT-4, TTS-1-HD, Whisper, Embeddings)
- Supabase (PostgreSQL + pgvector)
- WebSocket for real-time communication
- ffmpeg for audio processing

### Frontend
- Next.js 15 (App Router)
- React 19
- Tailwind CSS
- Canvas API for waveform visualization
- WebSocket client

## Project Structure

```
voice-podcast-ai/
├── backend/          # Node.js + TypeScript backend
├── frontend/         # Next.js frontend
├── database/         # Database schema and migrations
├── shared/           # Shared types and utilities
├── docs/             # Documentation
└── scripts/          # Setup and utility scripts
```

## Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL with pgvector extension
- OpenAI API key
- Supabase project

### Installation

1. **Clone and navigate**
   ```bash
   cd voice-podcast-ai
   ```

2. **Install backend dependencies**
   ```bash
   cd backend
   npm install
   ```

3. **Install frontend dependencies**
   ```bash
   cd ../frontend
   npm install
   ```

4. **Set up environment variables**
   ```bash
   # Backend
   cp backend/.env.example backend/.env
   # Edit backend/.env with your credentials

   # Frontend
   cp frontend/.env.example frontend/.env
   # Edit frontend/.env with your credentials
   ```

5. **Set up database**
   ```bash
   # Run migrations
   cd database
   psql -U your_user -d your_database -f schema.sql
   ```

6. **Start development servers**
   ```bash
   # Terminal 1: Backend
   cd backend
   npm run dev

   # Terminal 2: Frontend
   cd frontend
   npm run dev
   ```

7. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:3001
   - Admin Dashboard: http://localhost:3000/induction/admin

## Documentation

- [Setup Guide](docs/SETUP.md) - Detailed setup instructions
- [Architecture](docs/ARCHITECTURE.md) - System design and architecture
- [API Documentation](docs/API.md) - API endpoints and WebSocket events
- [Deployment Guide](docs/DEPLOYMENT.md) - Production deployment
- [OpenAI Configuration](docs/OPENAI_SETUP.md) - OpenAI API setup

## Usage

### For HR Admins

1. Create a new induction session
2. Add new employees to the session
3. Start the session at scheduled time
4. Monitor progress in admin dashboard

### For New Employees

1. Receive induction link via email
2. Join session at scheduled time
3. Listen to AI host presentation
4. Ask questions anytime using voice or text
5. Complete all sections to receive certificate

## Cost Estimation

**Per employee (25-minute induction)**: ~$0.46
- Script Generation: $0.12
- TTS Audio: $0.15
- Voice Questions: $0.05
- Answer Generation: $0.08
- Answer TTS: $0.06
- Embeddings: $0.002

**For 100 employees/year**: ~$46

## Development

### Backend
```bash
cd backend
npm run dev          # Start development server
npm run build        # Build for production
npm run lint         # Run ESLint
npm run type:check   # TypeScript type checking
```

### Frontend
```bash
cd frontend
npm run dev          # Start development server
npm run build        # Build for production
npm run lint         # Run ESLint
```

## Environment Variables

### Backend (.env)
```
OPENAI_API_KEY=sk-...
SUPABASE_URL=https://...
SUPABASE_KEY=...
DATABASE_URL=postgresql://...
PORT=3001
NODE_ENV=development
```

### Frontend (.env)
```
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WS_URL=ws://localhost:3001
```

## Contributing

This is a self-contained project designed to be portable. When moving to another project:

1. Copy the entire `voice-podcast-ai/` folder
2. Update environment variables
3. Run database migrations
4. Install dependencies
5. Start servers

## License

Proprietary - Internal HR Tool

## Support

For questions or issues:
- Check [docs/](docs/) directory
- Review API documentation
- Contact development team

---

**Built with OpenAI Platform** - GPT-4, TTS, Whisper, Embeddings
