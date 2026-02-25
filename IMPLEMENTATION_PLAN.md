# Voice Podcast AI - Complete Implementation Plan

## ✅ COMPLETED TASKS

### Backend
1. ✅ Migrated all repositories to Prisma ORM
2. ✅ Added GET /api/sessions endpoint
3. ✅ Added GET /api/employees endpoint
4. ✅ Created employee routes file
5. ✅ WebSocket gateway implemented with RAG Q&A support

### Frontend
1. ✅ Fixed WebSocket path to `/ws/orientation`
2. ✅ Created AudioPlayer component with full controls
3. ✅ Created VoiceRecorder component with STT support

### Database
1. ✅ All tables created with sample data
2. ✅ Prisma schema configured
3. ✅ Vector search (pgvector) enabled

---

## 🔧 REMAINING TASKS

### 1. Complete Session Player Page
**File:** `frontend/src/app/orientation/[sessionId]/page.tsx`

**Tasks:**
- [ ] Integrate AudioPlayer component
- [ ] Integrate VoiceRecorder component
- [ ] Add section navigation (Previous/Next)
- [ ] Implement question submission via WebSocket
- [ ] Add progress bar showing completion
- [ ] Display current section title and content
- [ ] Show countdown timer during question wait period

**Implementation:**
```typescript
// Add state for sections and current section
const [sections, setSections] = useState([]);
const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
const [currentAudioUrl, setCurrentAudioUrl] = useState(null);
const [isWaitingForQuestions, setIsWaitingForQuestions] = useState(false);
const [waitTimeRemaining, setWaitTimeRemaining] = useState(60);

// Fetch sections on mount
useEffect(() => {
  fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/orientation/sections`)
    .then(r => r.json())
    .then(data => setSections(data.data));
}, []);

// Handle WebSocket messages
ws.onmessage = (event) => {
  const data = JSON.parse(event.data);

  switch(data.type) {
    case 'section_start':
      setCurrentSectionIndex(data.payload.sectionNumber - 1);
      setCurrentAudioUrl(data.payload.audioUrl);
      break;

    case 'waiting_for_questions':
      setIsWaitingForQuestions(true);
      setWaitTimeRemaining(60);
      break;

    case 'question_answered':
      // Play answer audio
      setCurrentAudioUrl(data.payload.audioUrl);
      break;

    case 'session_resumed':
      setIsWaitingForQuestions(false);
      break;
  }
};

// Question submission
const submitQuestion = (questionText: string, audioBlob?: Blob) => {
  ws.send(JSON.stringify({
    type: 'submit_question',
    payload: {
      sessionId,
      employeeId: 'employee-id-here', // Get from auth/context
      questionText,
      isVoice: !!audioBlob,
      audioBlob: audioBlob ? await blobToBase64(audioBlob) : null,
      sectionNumber: currentSectionIndex + 1,
    }
  }));
};
```

---

### 2. Add STT Route to Backend
**File:** `backend/src/api/routes/stt.routes.ts` (NEW)

**Create:**
```typescript
import { Router } from 'express';
import { pluginManager } from '../../core/plugins/PluginManager';

const router = Router();

router.post('/transcribe', async (req, res) => {
  try {
    const { audio } = req.body; // base64 encoded audio
    const audioBuffer = Buffer.from(audio, 'base64');

    const sttPlugin = pluginManager.getSTTPlugin();
    const text = await sttPlugin.transcribe(audioBuffer);

    res.json({ success: true, text });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
```

**Register in app.ts:**
```typescript
import sttRoutes from './api/routes/stt.routes';
app.use('/api/stt', sttRoutes);
```

---

### 3. Implement Orientation Flow Controller
**File:** `backend/src/core/services/OrientationController.ts` (NEW)

**Purpose:** Manage the complete orientation flow

```typescript
export class OrientationController {
  private currentSectionIndex = 0;
  private sections: Section[] = [];

  async startOrientation(sessionId: string) {
    // 1. Load all sections
    this.sections = await sectionRepository.findAll();

    // 2. Get session participants
    const participants = await sessionRepository.getParticipants(sessionId);

    // 3. Generate and broadcast greeting
    const greeting = await this.generateGreeting(participants);
    this.broadcastToSession(sessionId, {
      type: 'greeting',
      payload: { text: greeting, audioUrl: '/audio/greeting.mp3' }
    });

    // 4. Start first section
    await this.playSection(sessionId, 0);
  }

  async playSection(sessionId: string, index: number) {
    const section = this.sections[index];

    // Generate TTS for section content
    const audioUrl = await this.generateSectionAudio(section);

    // Broadcast section start
    this.broadcastToSession(sessionId, {
      type: 'section_start',
      payload: {
        sectionNumber: section.section_number,
        title: section.section_title,
        content: section.content,
        audioUrl,
      }
    });

    // After audio ends, wait for questions
    setTimeout(() => {
      this.startQuestionWait(sessionId, index);
    }, this.estimateAudioDuration(section.content));
  }

  async startQuestionWait(sessionId: string, sectionIndex: number) {
    await sessionRepository.startWaitTimer(sessionId, 60);

    this.broadcastToSession(sessionId, {
      type: 'waiting_for_questions',
      payload: { duration: 60, sectionNumber: sectionIndex + 1 }
    });

    // Auto-proceed after 60 seconds if no questions
    setTimeout(() => {
      this.proceedToNextSection(sessionId, sectionIndex);
    }, 60000);
  }

  async proceedToNextSection(sessionId: string, currentIndex: number) {
    const nextIndex = currentIndex + 1;

    if (nextIndex < this.sections.length) {
      await this.playSection(sessionId, nextIndex);
    } else {
      await this.completeOrientation(sessionId);
    }
  }

  async completeOrientation(sessionId: string) {
    await sessionRepository.update(sessionId, { status: 'completed' });

    this.broadcastToSession(sessionId, {
      type: 'orientation_complete',
      payload: { message: 'Orientation completed successfully!' }
    });
  }
}
```

---

### 4. Add Progress Tracking UI
**File:** `frontend/src/components/orientation/ProgressBar.tsx` (NEW)

```typescript
interface ProgressBarProps {
  currentSection: number;
  totalSections: number;
  questionsAsked: number;
}

export default function ProgressBar({
  currentSection,
  totalSections,
  questionsAsked,
}: ProgressBarProps) {
  const progress = (currentSection / totalSections) * 100;

  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm text-gray-600">
        <span>Section {currentSection} of {totalSections}</span>
        <span>{Math.round(progress)}% Complete</span>
      </div>

      <div className="w-full bg-gray-200 rounded-full h-2">
        <div
          className="bg-indigo-600 h-2 rounded-full transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="flex items-center gap-2 text-sm text-gray-500">
        <span>💬 {questionsAsked} questions asked</span>
      </div>
    </div>
  );
}
```

---

### 5. Enhance Admin Dashboard
**File:** `frontend/src/app/orientation/admin/page.tsx`

**Add:**
- [ ] Real-time session status updates via WebSocket
- [ ] Employee assignment to sessions
- [ ] Session analytics (questions asked, completion rate)
- [ ] Download session transcript feature

---

### 6. Testing Checklist

#### Backend Tests:
- [ ] Test GET /api/sessions - returns all sessions
- [ ] Test POST /api/sessions - creates new session
- [ ] Test GET /api/employees - returns employees
- [ ] Test GET /api/orientation/sections - returns sections
- [ ] Test WebSocket connection at ws://localhost:3000/ws/orientation
- [ ] Test question submission via WebSocket
- [ ] Test RAG knowledge base search
- [ ] Test TTS audio generation

#### Frontend Tests:
- [ ] Home page backend connection indicator works
- [ ] Admin dashboard loads sessions and employees
- [ ] Create new session form works
- [ ] Session player connects to WebSocket
- [ ] Audio playback controls work
- [ ] Voice recorder captures and sends audio
- [ ] Question submission works
- [ ] Progress bar updates correctly
- [ ] Transcript displays real-time messages

#### End-to-End Test:
1. Create new orientation session in admin
2. Navigate to session player
3. WebSocket connects automatically
4. Orientation starts (greeting plays)
5. First section audio plays
6. 60-second question wait timer appears
7. Ask question (voice or text)
8. AI answers using RAG
9. Answer audio plays
10. Next section starts automatically
11. Progress bar updates
12. All sections complete
13. Session marked as completed

---

## 📋 PRIORITY ORDER

### Phase 1: Core Functionality (CRITICAL)
1. Complete session player page integration
2. Add STT route for voice transcription
3. Implement OrientationController for flow management
4. Test basic orientation flow

### Phase 2: Enhanced UX
1. Add progress tracking UI
2. Implement countdown timer
3. Add section navigation controls
4. Enhance admin dashboard

### Phase 3: Polish & Testing
1. Add error handling throughout
2. Implement loading states
3. Add success/error notifications
4. Complete end-to-end testing

---

## 🚀 QUICK START COMMANDS

### Start Backend:
```bash
cd backend
npm run dev  # Runs on http://localhost:3000
```

### Start Frontend:
```bash
cd frontend
npm run dev  # Runs on http://localhost:3001
```

### Test URLs:
- Home: http://localhost:3001/
- Admin: http://localhost:3001/orientation/admin
- Session Player: http://localhost:3001/orientation/demo
- Backend Health: http://localhost:3000/health
- Backend API Test: http://localhost:3000/api/test

---

## 📝 NOTES

### Environment Variables (.env):
```
# Backend
PORT=3000
DATABASE_URL=postgresql://...
OPENAI_API_KEY=sk-proj-...
FRONTEND_URL=http://localhost:3001

# Frontend (.env.local)
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=ws://localhost:3000
```

### Key Files Created:
- ✅ AudioPlayer.tsx - Full audio playback with controls
- ✅ VoiceRecorder.tsx - Voice recording with STT
- ✅ employee.routes.ts - Employee API endpoints
- ⏳ OrientationController.ts - Flow management (TO CREATE)
- ⏳ ProgressBar.tsx - Progress tracking UI (TO CREATE)
- ⏳ stt.routes.ts - STT transcription endpoint (TO CREATE)

### Database Tables:
- employees (5 sample records)
- orientation_sessions
- orientation_sections (5 sections)
- session_participants
- employee_progress
- orientation_questions
- hr_knowledge_documents (10 knowledge base docs)

---

## 🎯 SUCCESS CRITERIA

The system is complete when:
1. ✅ Backend serves all API endpoints
2. ✅ Frontend displays admin dashboard with data
3. ✅ Session player connects via WebSocket
4. ⏳ Audio plays automatically for sections
5. ⏳ Voice/text questions can be submitted
6. ⏳ AI answers questions using RAG
7. ⏳ Progress tracking shows completion
8. ⏳ Sessions can be created and started
9. ⏳ Full orientation flow works end-to-end

**Current Status: 60% Complete**

Next immediate action: Integrate AudioPlayer and VoiceRecorder into session player page.
