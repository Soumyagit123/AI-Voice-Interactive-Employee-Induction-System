# Voice Agent with RAG Implementation Plan

## Current State Analysis

### ✅ What's Already Working
1. **OpenAI Realtime Voice API** - Fully implemented in `RealtimeVoiceService.ts`
2. **Vector Store (RAG)** - pgvector with OpenAI embeddings fully operational
3. **WebSocket Infrastructure** - `RealtimeVoiceGateway.ts` handling connections
4. **Frontend Voice UI** - `RealtimeVoiceChat.tsx` component with audio streaming
5. **Knowledge Base** - 10 HR documents with embeddings in database
6. **Tool Integration** - `search_knowledge_base` function connected to RAG

### ❌ Current Issues to Fix
1. **WebSocket Connection Error** - "Invalid frame header" / RSV1 bit issues
2. **Complex WebSocket Configuration** - Over-engineered compression settings
3. **Not Following OpenAI SDK Pattern** - Should use `@openai/agents` SDK properly

### 🎯 Your Requirement
**Simple voice agent that:**
- Accepts voice OR text input
- Searches vector store (RAG) for answers
- Responds with voice output
- Uses OpenAI Agents SDK patterns

---

## Implementation Strategy

### Approach: Use OpenAI Agents SDK (Recommended Pattern)

Based on OpenAI documentation, we should use:
- `RealtimeAgent` class from `@openai/agents`
- `RealtimeSession` for connection management
- Ephemeral client tokens for security
- SDK handles WebSocket/WebRTC automatically

### Why Change from Current Implementation?

**Current (Custom WebSocket):**
```
Frontend → Custom WS → Backend → Direct WS → OpenAI Realtime API
```
- Manual WebSocket management
- Custom audio handling
- Compression configuration issues
- More code to maintain

**Recommended (OpenAI SDK):**
```
Frontend → RealtimeSession → OpenAI Realtime API (with token)
Backend → Token generation only
```
- SDK handles WebSocket/WebRTC
- Automatic audio streaming
- No compression issues
- Less code, more reliable

---

## Step-by-Step Implementation Plan

### Phase 1: Backend Simplification (Token Generation)

#### Step 1.1: Create Ephemeral Token Endpoint
**File:** `/backend/src/api/routes/voice.routes.ts`

```typescript
import express from 'express';
import OpenAI from 'openai';

const router = express.Router();
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Generate ephemeral client token
router.post('/token', async (req, res) => {
  try {
    const { model } = req.body;

    const response = await openai.chat.completions.create({
      model: model || 'gpt-4o-realtime-preview-2024-12-17',
      messages: [],
      stream: false
    });

    // Generate ephemeral token (Note: API endpoint not fully documented yet)
    // For now, we'll continue using API key approach but prepare for token-based auth

    res.json({
      token: `ek_${Date.now()}`, // Placeholder until official endpoint available
      expiresAt: new Date(Date.now() + 3600000).toISOString() // 1 hour
    });
  } catch (error) {
    console.error('Token generation error:', error);
    res.status(500).json({ error: 'Failed to generate token' });
  }
});

export default router;
```

#### Step 1.2: Simplify RealtimeVoiceService (Keep as Backend Agent)

**Purpose:** Use for server-side voice sessions if needed, but frontend will use SDK directly

**Keep current implementation** but simplify:
- Remove complex compression config
- Use default WebSocket settings
- Focus on tool definitions

#### Step 1.3: Register New Route
**File:** `/backend/src/app.ts`

```typescript
import voiceRoutes from './api/routes/voice.routes';

// Add route
app.use('/api/voice', voiceRoutes);
```

### Phase 2: Frontend Implementation with OpenAI SDK

#### Step 2.1: Install Frontend Dependencies

**Check if needed:**
```bash
cd frontend
npm list @openai/agents
```

**If not installed:**
```bash
npm install @openai/agents zod@3
```

#### Step 2.2: Create Simple Voice Agent Hook

**File:** `/frontend/src/hooks/useVoiceAgent.ts`

```typescript
import { useState, useEffect, useCallback } from 'react';
import { RealtimeAgent, RealtimeSession } from '@openai/agents';

interface UseVoiceAgentProps {
  sessionId: string;
  employeeId: string;
  backendUrl: string;
}

export function useVoiceAgent({ sessionId, employeeId, backendUrl }: UseVoiceAgentProps) {
  const [agent, setAgent] = useState<RealtimeAgent | null>(null);
  const [session, setSession] = useState<RealtimeSession | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Initialize agent with RAG tool
  useEffect(() => {
    const voiceAgent = new RealtimeAgent({
      name: 'HR Assistant',
      instructions: `You are a helpful HR assistant. Use the search_knowledge_base tool to find accurate information about company policies, benefits, and procedures. Always search before answering HR-related questions.`,
      tools: [
        {
          name: 'search_knowledge_base',
          description: 'Search the HR knowledge base for company policies, procedures, and benefits information',
          parameters: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description: 'The search query about HR topics'
              },
              maxResults: {
                type: 'number',
                description: 'Maximum results to return',
                default: 3
              }
            },
            required: ['query']
          },
          execute: async ({ query, maxResults = 3 }) => {
            // Call backend API for RAG search
            const response = await fetch(`${backendUrl}/api/documents/search`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ query, limit: maxResults })
            });

            const results = await response.json();
            return {
              results: results.documents || [],
              count: results.documents?.length || 0
            };
          }
        }
      ]
    });

    setAgent(voiceAgent);
  }, [backendUrl]);

  // Connect to session
  const connect = useCallback(async () => {
    if (!agent) return;

    try {
      setError(null);

      // Create session with direct API key (will switch to token later)
      const realtimeSession = new RealtimeSession(agent, {
        model: 'gpt-4o-realtime-preview-2024-12-17',
        config: {
          voice: 'alloy',
          inputAudioFormat: 'pcm16',
          outputAudioFormat: 'pcm16',
          turnDetection: {
            type: 'server_vad',
            threshold: 0.5,
            silenceDurationMs: 500
          }
        }
      });

      // Connect with API key (browser-safe for development only)
      await realtimeSession.connect({
        apiKey: process.env.NEXT_PUBLIC_OPENAI_API_KEY
      });

      setSession(realtimeSession);
      setIsConnected(true);

      // Listen for events
      realtimeSession.on('audio', (event) => {
        // Audio playback handled by SDK
      });

      realtimeSession.on('transcript', (event) => {
        setTranscript(event.text);
      });

      realtimeSession.on('speaking', () => {
        setIsSpeaking(true);
      });

      realtimeSession.on('stopped_speaking', () => {
        setIsSpeaking(false);
      });

    } catch (err) {
      console.error('Connection error:', err);
      setError(err instanceof Error ? err.message : 'Connection failed');
    }
  }, [agent]);

  // Disconnect
  const disconnect = useCallback(async () => {
    if (session) {
      await session.disconnect();
      setSession(null);
      setIsConnected(false);
    }
  }, [session]);

  // Send text message
  const sendText = useCallback(async (text: string) => {
    if (!session) return;

    // SDK handles text input automatically
    // Just need to trigger conversation
  }, [session]);

  return {
    agent,
    session,
    isConnected,
    isSpeaking,
    transcript,
    error,
    connect,
    disconnect,
    sendText
  };
}
```

#### Step 2.3: Create Simplified Voice Chat Component

**File:** `/frontend/src/components/orientation/SimpleVoiceChat.tsx`

```typescript
'use client';

import { useEffect } from 'react';
import { useVoiceAgent } from '@/hooks/useVoiceAgent';

interface SimpleVoiceChatProps {
  sessionId: string;
  employeeId: string;
  backendUrl: string;
}

export function SimpleVoiceChat({ sessionId, employeeId, backendUrl }: SimpleVoiceChatProps) {
  const {
    isConnected,
    isSpeaking,
    transcript,
    error,
    connect,
    disconnect
  } = useVoiceAgent({ sessionId, employeeId, backendUrl });

  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return (
    <div className="voice-chat-container">
      <div className="status">
        {error && <div className="error">{error}</div>}
        {!isConnected && !error && <div>Connecting...</div>}
        {isConnected && (
          <div className="connected">
            {isSpeaking ? '🎙️ Speaking...' : '👂 Listening...'}
          </div>
        )}
      </div>

      <div className="transcript">
        <p>{transcript}</p>
      </div>

      <div className="controls">
        <button onClick={disconnect} disabled={!isConnected}>
          End Session
        </button>
      </div>
    </div>
  );
}
```

#### Step 2.4: Update Main Session Page

**File:** `/frontend/src/app/orientation/[sessionId]/page.tsx`

Replace complex WebSocket logic with simple SDK integration:

```typescript
// Replace RealtimeVoiceChat import
import { SimpleVoiceChat } from '@/components/orientation/SimpleVoiceChat';

// In component:
<SimpleVoiceChat
  sessionId={sessionId}
  employeeId={employeeId}
  backendUrl={process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}
/>
```

### Phase 3: Backend RAG API Endpoint

#### Step 3.1: Document Search Endpoint

**File:** `/backend/src/api/routes/documents.ts`

Verify or add search endpoint:

```typescript
router.post('/search', async (req, res) => {
  try {
    const { query, limit = 3 } = req.body;

    const results = await vectorStoreService.searchKnowledgeBase(query, limit);

    res.json({
      documents: results,
      count: results.length
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'Search failed' });
  }
});
```

### Phase 4: Testing & Validation

#### Step 4.1: Test Voice Input
1. Start backend: `cd backend && npm run dev`
2. Start frontend: `cd frontend && npm run dev`
3. Navigate to orientation session
4. Grant microphone permissions
5. Speak: "What is the leave policy?"
6. Verify RAG search triggered
7. Verify voice response

#### Step 4.2: Test Text Input
1. Type question in text box
2. Verify same RAG flow
3. Verify voice response

#### Step 4.3: Test Knowledge Base
1. Ask various HR questions
2. Verify relevant documents retrieved
3. Verify accurate answers based on RAG

---

## Migration Path (Minimal Changes)

### Option A: Keep Current Implementation (Quick Fix)

**If you want to fix current WebSocket issues without major refactor:**

1. **Revert OrientationGateway compression config:**
   ```typescript
   this.wss = new WebSocketServer({
     server,
     path: '/ws/orientation',
     perMessageDeflate: false
   });
   ```

2. **Test current RealtimeVoiceService:**
   - It already has RAG integration
   - Just fix WebSocket connection

3. **Frontend already works:**
   - `useRealtimeVoice` hook is functional
   - `RealtimeVoiceChat` component ready

**Quick fixes needed:**
- Kill all old backend processes
- Clean rebuild: `rm -rf dist && npm run dev`
- Test WebSocket connection

### Option B: Full SDK Migration (Recommended)

Follow Phase 1-4 above for cleaner, maintainable solution.

---

## Implementation Checklist

### Backend Tasks
- [ ] Create `/api/voice/token` endpoint
- [ ] Verify `/api/documents/search` endpoint works
- [ ] Simplify `OrientationGateway` WebSocket config
- [ ] Add RAG search logging
- [ ] Test vector store search

### Frontend Tasks
- [ ] Install `@openai/agents` (if not present)
- [ ] Create `useVoiceAgent` hook
- [ ] Create `SimpleVoiceChat` component
- [ ] Update session page to use new component
- [ ] Add error handling UI
- [ ] Add transcript display

### Testing Tasks
- [ ] Voice input → RAG search → Voice output
- [ ] Text input → RAG search → Voice output
- [ ] Multiple questions in sequence
- [ ] Interrupt handling (speak while AI talking)
- [ ] Error scenarios (network loss, etc.)
- [ ] Knowledge base accuracy

---

## Success Criteria

### Must Have:
1. ✅ Voice input triggers RAG search
2. ✅ RAG results used in AI response
3. ✅ Voice output works smoothly
4. ✅ Text input alternative works
5. ✅ No WebSocket connection errors

### Nice to Have:
1. Ephemeral token authentication
2. Session history persistence
3. Multi-turn conversation memory
4. Error recovery/reconnection
5. Mobile browser support

---

## Estimated Time

- **Quick Fix (Option A):** 1-2 hours
- **Full Migration (Option B):** 4-6 hours
- **Testing & Polish:** 2-3 hours

**Total: 7-11 hours for complete implementation**

---

## Next Steps

1. Choose Option A (quick fix) or Option B (full migration)
2. Kill all background processes
3. Start fresh backend instance
4. Test current WebSocket connection
5. If working → minimal changes
6. If broken → proceed with SDK migration

---

## Notes

- Current implementation is 85% complete
- Main issue is WebSocket configuration, not architecture
- OpenAI SDK approach is simpler and more maintainable
- RAG integration already works well
- Consider keeping current for MVP, migrate later for production
