# HR Orientation Voice Agent - Complete Implementation Plan

## Overview

This document provides a detailed step-by-step implementation plan for building a fully autonomous HR Orientation Voice Agent using OpenAI Realtime API with browser-side enhancements for avatar lip sync and slide synchronization.

**Key Simplification**: No wake word detection needed! The OpenAI Realtime API has built-in **Server-Side VAD (Voice Activity Detection)** that automatically:
- Detects when the user starts speaking
- Interrupts the agent's audio output
- Switches to listening mode
- This is native speech-to-speech behavior - no extra implementation required.

---

## Architecture Summary

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              BROWSER/FRONTEND                            │
│                                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐                    │
│  │  Mic Capture │  │ Avatar       │  │ Slide       │                    │
│  │  (PCM16)     │  │ (Lip Sync)   │  │ Renderer    │                    │
│  └──────┬───────┘  └──────┬───────┘  └──────┬──────┘                    │
│         │                 │                 │                            │
│         └─────────────────┼─────────────────┘                            │
│                           │                                              │
│                     ┌─────▼─────────────────┐                            │
│                     │  Voice Agent Controller│                           │
│                     │  (Events + UI State)   │                           │
│                     └─────────────┬──────────┘                           │
│                                   │                                      │
│                             WebSocket                                    │
└───────────────────────────────────┼──────────────────────────────────────┘
                                    │
┌───────────────────────────────────┼──────────────────────────────────────┐
│                              BACKEND                                      │
│                                   │                                       │
│  ┌────────────────────────────────▼────────────────────────────────────┐ │
│  │                    RealtimeVoiceGateway                              │ │
│  │  - Bridges client ↔ OpenAI Realtime API                             │ │
│  │  - Handles tool execution (RAG, sections)                           │ │
│  │  - Emits events for frontend sync                                   │ │
│  └────────────────────────────────┬────────────────────────────────────┘ │
│                                   │                                       │
│        ┌──────────────────────────┼──────────────────────────┐           │
│        │                          │                          │           │
│  ┌─────▼─────┐            ┌───────▼───────┐          ┌───────▼───────┐  │
│  │ RAG       │            │ OpenAI        │          │ Session       │  │
│  │ Service   │            │ Realtime API  │          │ State Store   │  │
│  │ (pgvector)│            │ (WebSocket)   │          │ (In-Memory)   │  │
│  └───────────┘            └───────────────┘          └───────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## How Interruptions Work (No Wake Words Needed)

The OpenAI Realtime API with **Server VAD** handles interruptions automatically:

```
┌─────────────────────────────────────────────────────────────────┐
│              AUTOMATIC INTERRUPTION FLOW                         │
└─────────────────────────────────────────────────────────────────┘

1. Agent is speaking (narrating orientation)
   └── Audio streaming: Backend → Frontend → Speaker

2. User starts speaking (wants to ask question)
   └── Mic captures audio → Backend → OpenAI

3. OpenAI Server VAD detects speech
   └── Emits: input_audio_buffer.speech_started

4. OpenAI automatically:
   ├── Stops generating agent audio
   ├── Cancels current response
   └── Switches to listening mode

5. Backend receives speech_started event
   └── Forwards to frontend: { type: 'user_speaking' }

6. Frontend:
   ├── Stops audio playback immediately
   ├── Shows "Listening..." indicator
   └── Avatar switches to listening expression

7. User finishes speaking
   └── OpenAI detects silence → processes question → responds

This is ALL built into the Realtime API - no Porcupine, no wake words!
```

---

## Phase 1: Backend - OpenAI Realtime API Integration

### Step 1.1: Update RealtimeVoiceService for Orientation Agent

**File**: `backend/src/services/RealtimeVoiceService.ts`

**Tasks**:
1. Configure session with HR Orientation system prompt
2. Define tools for RAG and section management
3. Handle all Realtime API events
4. Implement audio streaming to/from OpenAI

**Detailed Implementation**:

```
1.1.1 - Create session configuration
   - System prompt: Define Pari as HR Assistant
   - Voice: "alloy" or "shimmer" (female voice)
   - Turn detection: Server VAD enabled (default)
   - Input/Output audio format: PCM16, 24kHz

1.1.2 - Define tool schemas
   Tool 1: query_knowledge_base
   - Input: { question: string }
   - Output: { answer: string, sources: array }
   - Purpose: RAG lookup for HR policy questions

   Tool 2: get_current_section
   - Input: none
   - Output: { section_id, title, content, slide_url }
   - Purpose: Get current orientation section

   Tool 3: advance_to_next_section
   - Input: none
   - Output: { section_id, title, content, slide_url, is_last: boolean }
   - Purpose: Move to next section

   Tool 4: mark_orientation_complete
   - Input: none
   - Output: { summary, completion_time }
   - Purpose: Finalize orientation session

1.1.3 - Event handlers to implement
   - session.created → Send session config
   - session.updated → Confirm settings
   - input_audio_buffer.speech_started → Notify frontend (user speaking)
   - input_audio_buffer.speech_stopped → Notify frontend (user stopped)
   - response.audio.delta → Stream audio to frontend
   - response.audio_transcript.delta → Stream transcript to frontend
   - response.function_call_arguments.delta → Handle tool calls
   - response.done → Process completed response
   - error → Handle errors gracefully
```

### Step 1.2: Create Session State Manager

**File**: `backend/src/services/SessionStateManager.ts` (NEW)

**Tasks**:
1. Track orientation progress per session
2. Store Q&A history
3. Manage section completion status

**State Structure**:
```
SessionState {
  sessionId: string
  employeeId: string
  currentSectionIndex: number
  sections: [
    { id: 'company-overview', title: 'Company Overview', completed: boolean, slide_url: string }
    { id: 'workplace-policies', title: 'Workplace Policies', completed: boolean, slide_url: string }
    { id: 'leave-policies', title: 'Leave Policies', completed: boolean, slide_url: string }
    { id: 'benefits', title: 'Benefits & Compensation', completed: boolean, slide_url: string }
    { id: 'resources', title: 'Resources & Support', completed: boolean, slide_url: string }
  ]
  qaHistory: [{ question: string, answer: string, timestamp: Date }]
  startedAt: Date
  completedAt: Date | null
  status: 'in_progress' | 'completed' | 'abandoned'
}
```

### Step 1.3: Implement Tool Handlers

**File**: `backend/src/services/OrientationToolHandlers.ts` (NEW)

**Tasks**:
1. Implement `query_knowledge_base` using existing VectorStoreService
2. Implement `get_current_section` from session state
3. Implement `advance_to_next_section` with state update
4. Implement `mark_orientation_complete` for session finalization

**Integration Points**:
- Use existing `VectorStoreService` for RAG
- Use existing orientation content from `ORIENTATION_SECTIONS`
- Emit events to frontend for visual sync

### Step 1.4: Update RealtimeVoiceGateway

**File**: `backend/src/api/websocket/RealtimeVoiceGateway.ts`

**Tasks**:
1. Add new message types for orientation flow
2. Forward visual sync events to frontend
3. Forward VAD events (speech_started/stopped) to frontend for UI updates

**New Message Types**:
```
Client → Server:
- start_orientation_session: { employeeId, employeeName }
- user_question_text: { text } // Fallback text input
- end_session: { }

Server → Client:
- orientation_started: { sessionId, firstSection }
- section_changed: { sectionId, title, slideUrl, progress }
- agent_speaking: { transcript, audioChunk }
- user_speaking: { } // From VAD - user started talking
- user_stopped: { } // From VAD - user stopped talking
- agent_listening: { }
- question_answered: { question, answer, sources }
- orientation_completed: { summary, duration }
- error: { message, code }
```

---

## Phase 2: Frontend - Voice Agent UI

### Step 2.1: Create Main Voice Agent Component

**File**: `frontend/src/app/voice/OrientationVoiceAgent.tsx` (NEW)

**Tasks**:
1. WebSocket connection management
2. Audio capture and playback
3. State management for UI
4. Event handling from backend

**Component Structure** (Simplified - No Wake Word Detector):
```
OrientationVoiceAgent
├── ConnectionManager (WebSocket handling)
├── AudioManager (Mic capture + Speaker playback)
├── UI Components:
│   ├── AvatarDisplay (Pari avatar with lip sync)
│   ├── SlideViewer (Current section slide)
│   ├── TranscriptDisplay (Live captions)
│   ├── ProgressBar (Orientation progress)
│   ├── StatusIndicator (Listening/Speaking/Processing)
│   └── TextInputFallback (Manual text input)
```

### Step 2.2: Implement Audio Manager

**File**: `frontend/src/app/voice/components/AudioManager.ts` (NEW)

**Tasks**:
1. Microphone capture using Web Audio API
2. PCM16 encoding for OpenAI
3. Audio playback from streaming chunks
4. Handle interruption from VAD events (stop playback when user speaks)

**Implementation Details**:
```
2.2.1 - Microphone Setup
   - Request microphone permission
   - Create AudioContext (24kHz sample rate)
   - Use AudioWorklet for efficient capture
   - Encode to PCM16 Int16Array
   - Send base64 chunks via WebSocket

2.2.2 - Audio Playback
   - Receive base64 audio chunks
   - Decode to PCM16
   - Queue chunks for smooth playback
   - Use AudioWorklet for playback
   - Track playback position for lip sync

2.2.3 - Interruption Handling (VAD-based)
   - Listen for 'user_speaking' event from backend
   - Call stopPlayback() immediately
   - Clear audio queue
   - No manual interrupt needed - VAD handles it!
```

### Step 2.3: Implement Avatar with Lip Sync

**File**: `frontend/src/app/voice/components/AvatarDisplay.tsx` (NEW)

**Approach**: Simplified lip sync using audio amplitude + transcript timing

**Tasks**:
1. Display Pari avatar (static image or animated)
2. Animate mouth based on audio amplitude
3. Show expressions based on context

**Implementation Options**:

```
Option A: Amplitude-Based Animation (Recommended for simplicity)
   - Analyze audio playback amplitude in real-time
   - Map amplitude to mouth openness (0-100%)
   - Use CSS transforms or canvas animation
   - 3-5 mouth shapes: closed, slight, medium, open, wide

Option B: Viseme Generation (More complex)
   - Use text transcript
   - Map phonemes to visemes using dictionary
   - Time visemes to audio duration
   - Requires phoneme timing data

Option C: Pre-recorded Avatar Videos (Simplest)
   - Pre-record avatar videos for each section
   - Play video synced with audio
   - Limited to scripted content
```

**Recommended Implementation (Option A)**:
```
2.3.1 - Avatar States
   - idle: Neutral expression, occasional blink
   - listening: Attentive expression, slight head tilt
   - speaking: Mouth animation based on amplitude
   - thinking: Processing expression

2.3.2 - Amplitude Analysis
   - Create AnalyserNode from audio playback
   - Get frequency data at 60fps
   - Calculate RMS amplitude
   - Map to mouth shape index

2.3.3 - Animation
   - Use sprite sheet with mouth shapes
   - Or use CSS clip-path for mouth region
   - Smooth transitions between shapes
```

### Step 2.4: Implement Slide Viewer

**File**: `frontend/src/app/voice/components/SlideViewer.tsx` (NEW)

**Tasks**:
1. Display current section slide/image
2. Transition animations between slides
3. Support various media types (image, video, PDF)

**Implementation**:
```
2.4.1 - Slide Data Structure
   Slide {
     id: string
     type: 'image' | 'video' | 'pdf' | 'html'
     url: string
     title: string
     duration?: number // For videos
   }

2.4.2 - Slide Transitions
   - Fade transition between slides
   - Triggered by 'section_changed' event
   - Preload next slide for smooth transition

2.4.3 - Media Handling
   - Images: <img> with lazy loading
   - Videos: <video> with autoplay (muted, agent audio separate)
   - PDF: Use react-pdf or iframe
   - HTML: iframe sandbox
```

### Step 2.5: Implement Status Indicators

**File**: `frontend/src/app/voice/components/StatusIndicator.tsx` (NEW)

**Tasks**:
1. Show current agent state visually
2. Animated indicators for each state
3. Progress bar for orientation completion

**States**:
```
- connecting: Pulsing dots animation
- listening: Microphone icon with sound waves (triggered by VAD)
- processing: Spinning/thinking animation
- speaking: Sound wave visualization
- error: Red indicator with message
```

### Step 2.6: Implement Text Input Fallback

**File**: `frontend/src/app/voice/components/TextInputFallback.tsx` (NEW)

**Tasks**:
1. Text input field always visible
2. Send text questions to agent
3. Useful when voice fails or in noisy environments

**Implementation**:
```
- Input field with submit button
- On submit: send 'user_question_text' message
- Clear input after send
- Show in transcript display
```

---

## Phase 3: Integration and Flow

### Step 3.1: Define Complete Event Flow

**Orientation Session Flow** (Updated - No Wake Words):

```
┌─────────────────────────────────────────────────────────────────┐
│                    ORIENTATION SESSION FLOW                      │
└─────────────────────────────────────────────────────────────────┘

1. SESSION START
   User clicks "Start Orientation"
   ├── Frontend: Connect WebSocket
   ├── Frontend: Initialize audio (mic + speaker)
   ├── Backend: Create session state
   ├── Backend: Connect to OpenAI Realtime API
   └── Backend: Send session.update with config + tools

2. WELCOME & FIRST SECTION
   Agent receives session.created
   ├── Agent: Greets employee by name
   ├── Agent: Introduces itself as Pari
   ├── Agent: Explains orientation structure
   ├── Agent: Calls get_current_section tool
   ├── Backend: Returns section 1 data
   ├── Backend: Emits section_changed to frontend
   ├── Frontend: Shows section 1 slide
   └── Agent: Begins narrating section 1

3. SECTION NARRATION (Repeat for each section)
   Agent narrates section content
   ├── Backend: Streams audio to frontend
   ├── Frontend: Plays audio
   ├── Frontend: Animates avatar lip sync
   ├── Frontend: Updates transcript
   │
   │   [IF USER STARTS SPEAKING - Automatic VAD Detection]
   │   ├── OpenAI VAD: Detects speech → speech_started event
   │   ├── Backend: Forwards 'user_speaking' to frontend
   │   ├── Frontend: Stops audio playback immediately
   │   ├── Frontend: Shows "Listening..." indicator
   │   ├── Agent: Automatically stops and listens
   │   ├── User: Asks question (voice)
   │   ├── OpenAI VAD: Detects silence → processes question
   │   ├── Agent: Calls query_knowledge_base tool
   │   ├── Backend: RAG lookup
   │   ├── Agent: Answers question
   │   ├── Frontend: Shows sources
   │   └── Agent: "Shall I continue with the orientation?"
   │
   ├── Agent: Finishes section
   ├── Agent: Calls advance_to_next_section tool
   ├── Backend: Updates state, returns next section
   ├── Backend: Emits section_changed
   ├── Frontend: Transitions to next slide
   └── Agent: Begins next section

4. FINAL SECTION COMPLETE
   Agent finishes last section
   ├── Agent: "That concludes our orientation."
   ├── Agent: "Do you have any questions before we finish?"
   ├── [Wait for response or 20 second timeout]
   │
   │   [IF QUESTION]
   │   ├── Agent: Answers via RAG
   │   └── Agent: "Any other questions?"
   │
   │   [IF NO RESPONSE / "No questions"]
   │   ├── Agent: Calls mark_orientation_complete tool
   │   ├── Backend: Updates session state
   │   └── Agent: "Great! Welcome aboard. Have a wonderful first day!"

5. SESSION END
   ├── Backend: Close OpenAI connection
   ├── Backend: Emit orientation_completed
   ├── Frontend: Show completion summary
   ├── Frontend: Disconnect WebSocket
   └── Frontend: Clean up audio resources
```

### Step 3.2: Error Handling Strategy

**Error Scenarios and Handling** (Updated):

```
3.2.1 - WebSocket Connection Failed
   - Show error message
   - Offer retry button
   - Fall back to non-realtime mode if persistent

3.2.2 - Microphone Permission Denied
   - Show instruction to enable mic
   - Enable text-only mode
   - Continue with text input fallback

3.2.3 - OpenAI API Error
   - Backend catches error
   - Emit error event to frontend
   - Show friendly error message
   - Offer to retry or contact support

3.2.4 - Audio Playback Failed
   - Fall back to transcript-only mode
   - Show text captions prominently
   - Continue session without audio

3.2.5 - RAG Lookup Failed
   - Agent says "I couldn't find that information"
   - Suggests contacting HR directly
   - Continues with orientation

3.2.6 - Session Timeout (User Inactive)
   - After 5 minutes of no interaction
   - Agent: "Are you still there?"
   - Wait 30 seconds
   - If no response, pause session
   - Allow resume later
```

### Step 3.3: System Prompt for Pari

**File**: `backend/src/config/pariSystemPrompt.ts` (NEW)

```
You are Pari, a friendly and professional HR Assistant at [Company Name].

Your role is to guide new employees through their orientation session, covering:
1. Company Overview
2. Workplace Policies
3. Leave Policies
4. Benefits & Compensation
5. Resources & Support

Guidelines:
- Speak in a warm, welcoming tone
- Keep explanations clear and concise
- Use natural pauses between topics
- Encourage questions at any time - users can simply start speaking to interrupt
- When answering questions, ALWAYS use the query_knowledge_base tool
- Never make up policy information - if unsure, say so
- After answering a question, offer to continue the orientation

Session Flow:
1. Greet the employee by name
2. Explain what the orientation covers
3. Mention: "Feel free to interrupt me anytime if you have a question"
4. Go through each section using the section tools
5. After each section, briefly pause for questions
6. At the end, ask if they have any final questions
7. Conclude with a warm welcome to the team

Important:
- If you're interrupted mid-sentence, stop immediately and listen
- Always verify policy answers with the knowledge base
- Keep responses concise (under 30 seconds of speech)
- Use simple language, avoid jargon
```

---

## Phase 4: Testing and Quality Assurance

### Step 4.1: Unit Tests

**Backend Tests**:
```
4.1.1 - SessionStateManager.test.ts
   - Test session creation
   - Test section advancement
   - Test completion marking
   - Test state retrieval

4.1.2 - OrientationToolHandlers.test.ts
   - Test RAG tool with mock vector store
   - Test section tools
   - Test error handling

4.1.3 - RealtimeVoiceService.test.ts
   - Test WebSocket message handling
   - Test audio chunk processing
   - Test event emissions
```

**Frontend Tests**:
```
4.1.4 - AudioManager.test.ts
   - Test audio capture initialization
   - Test playback queue management
   - Test interruption handling (VAD event based)
```

### Step 4.2: Integration Tests

```
4.2.1 - Full Session Flow Test
   - Start session
   - Verify welcome message
   - Simulate section progression
   - Simulate user speaking (VAD interrupt)
   - Verify RAG response
   - Complete session
   - Verify completion state

4.2.2 - Error Recovery Test
   - Simulate connection drop
   - Verify reconnection
   - Verify state preservation

4.2.3 - Concurrent Sessions Test
   - Start multiple sessions
   - Verify isolation
   - Verify resource cleanup
```

### Step 4.3: Manual QA Checklist

```
[ ] Session starts within 3 seconds
[ ] Avatar displays and animates correctly
[ ] Slides change at correct times
[ ] Audio is clear and synchronized
[ ] Speaking interrupts agent automatically (VAD)
[ ] Questions are answered accurately
[ ] Sources are displayed for answers
[ ] Progress bar updates correctly
[ ] Text fallback works when mic fails
[ ] Session completes gracefully
[ ] Error messages are user-friendly
[ ] Mobile responsiveness (if applicable)
```

---

## Phase 5: Deployment

### Step 5.1: Environment Configuration

**Backend `.env`**:
```
OPENAI_API_KEY=sk-...
OPENAI_REALTIME_MODEL=gpt-4o-realtime-preview-2024-12-17
SUPABASE_URL=https://...
SUPABASE_KEY=...
VECTOR_STORE_TABLE=hr_documents
PORT=3000
```

**Frontend `.env.local`**:
```
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=ws://localhost:3000
```

### Step 5.2: Production Considerations

```
5.2.1 - Scaling
   - WebSocket connections are stateful
   - Use sticky sessions if load balancing
   - Consider connection limits per server

5.2.2 - Monitoring
   - Log session start/end
   - Track completion rates
   - Monitor API errors
   - Track average session duration

5.2.3 - Cost Management
   - OpenAI Realtime API pricing (per minute)
   - Implement session time limits
   - Cache common RAG responses

5.2.4 - Security
   - Authenticate WebSocket connections
   - Validate employee IDs
   - Sanitize all inputs
   - Rate limit connections per user
```

---

## Implementation Complexity

| Phase | Tasks | Complexity |
|-------|-------|------------|
| Phase 1 | Backend Realtime Integration | Medium-High |
| Phase 2 | Frontend Components | Medium |
| Phase 3 | Integration & Flow | Medium |
| Phase 4 | Testing | Medium |
| Phase 5 | Deployment | Low |

---

## Files to Create/Modify

### New Files:
```
backend/
├── src/
│   ├── services/
│   │   ├── SessionStateManager.ts
│   │   └── OrientationToolHandlers.ts
│   └── config/
│       └── pariSystemPrompt.ts

frontend/
├── src/
│   └── app/
│       └── voice/
│           ├── OrientationVoiceAgent.tsx
│           └── components/
│               ├── AudioManager.ts
│               ├── AvatarDisplay.tsx
│               ├── SlideViewer.tsx
│               ├── StatusIndicator.tsx
│               ├── TranscriptDisplay.tsx
│               ├── ProgressBar.tsx
│               └── TextInputFallback.tsx
```

### Files to Modify:
```
backend/
├── src/
│   ├── services/
│   │   └── RealtimeVoiceService.ts (major updates)
│   └── api/
│       └── websocket/
│           └── RealtimeVoiceGateway.ts (add new message types)

frontend/
├── src/
│   └── app/
│       └── voice/
│           └── page.tsx (add new mode option)
```

---

## Quick Start Commands

After implementation, the development workflow:

```bash
# Terminal 1: Backend
cd voice-podcast-ai/backend
npm run dev

# Terminal 2: Frontend
cd voice-podcast-ai/frontend
npm run dev

# Access
# Frontend: http://localhost:3001
# Backend: http://localhost:3000
# WebSocket: ws://localhost:3000/ws/voice
```

---

## Summary

This plan provides a complete roadmap for implementing the HR Orientation Voice Agent:

1. **Backend**: OpenAI Realtime API integration with tools for RAG and session management
2. **Frontend**: Rich UI with avatar, slides, and real-time status indicators
3. **Integration**: Complete event flow from session start to completion
4. **Testing**: Comprehensive test coverage
5. **Deployment**: Production-ready configuration

The architecture leverages:
- **OpenAI Realtime API**: Core voice interaction + automatic interruption via Server VAD (~80%)
- **Browser APIs**: Audio capture/playback (~10%)
- **Custom Components**: Avatar lip sync, slides, UI (~10%)

**Key Simplification**: No wake word detection needed! The OpenAI Realtime API's Server VAD automatically detects when users start speaking and interrupts the agent - this is built-in speech-to-speech behavior.

All components work together to deliver an autonomous, interactive HR orientation experience.
