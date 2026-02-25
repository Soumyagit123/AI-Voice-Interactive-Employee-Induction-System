# Simple Agentic Podcast Flow

## 🎯 **What This App Should Do (SIMPLE)**

This is an **AI-powered voice orientation podcast** where:
1. **AI Agent speaks** orientation content from database
2. **Employees listen** and can ask questions anytime
3. **AI Agent answers** questions using HR knowledge base (vector search)
4. **Everything is voice** - AI speaks, employees can speak questions

---

## 🔄 **Simple Flow**

```
START ORIENTATION
    ↓
1. AI Agent: "Welcome! Let me start section 1..."
   → Fetch section 1 from database
   → OpenAI TTS speaks the content
   → Audio plays in browser
    ↓
2. AI Agent: "Any questions before we continue?"
   → Wait 60 seconds for questions
    ↓
3. Employee asks: "What is the leave policy?"
   → Voice → OpenAI Whisper → Text
   → Text → Vector Search HR Knowledge Base
   → Results → OpenAI Agent generates answer
   → Answer → OpenAI TTS → Audio
   → Audio plays in browser
    ↓
4. Repeat for sections 2, 3, 4, 5
    ↓
END ORIENTATION
```

---

## 📊 **What's MISSING Right Now**

### ✅ What Works:
- Database schema (Prisma)
- Frontend UI (AudioPlayer, VoiceRecorder, ProgressBar)
- WebSocket real-time connection
- OpenAI Agents SDK imported
- Vector Store Service ready

### ❌ What's NOT Working:
1. **No Database Data** - Need to seed sections & HR knowledge
2. **Agent Not Running** - `OrientationWorkflow` exists but not called
3. **No TTS Integration** - AI can't speak yet (no OpenAI TTS plugin loaded)
4. **No STT Integration** - Can't transcribe voice questions yet
5. **No Auto-Flow** - Sections don't play automatically

---

## 🚀 **SIMPLE FIX - 3 Steps**

### **Step 1: Seed Database** (2 minutes)

Create sample data:

```bash
cd backend
npx ts-node prisma/seed.ts
```

This creates:
- 5 orientation sections with content
- 10 HR knowledge documents
- 5 sample employees

### **Step 2: Enable OpenAI APIs** (1 minute)

Add to `backend/.env`:
```env
OPENAI_API_KEY=your-key-here
```

### **Step 3: Wire Agent to WebSocket** (Code fix needed)

**Current Problem:**
- WebSocket receives question → Tries to save to DB → Crashes
- No agent is called to generate answer
- No TTS is called to speak answer

**Simple Solution:**
When question comes in:
1. Call `OrientationWorkflow.createQuestionHandlerAgent()`
2. Agent searches knowledge base with RAG
3. Agent generates answer text
4. Convert answer to speech with TTS
5. Send audio URL to frontend
6. Frontend plays audio

---

## 💡 **WHAT YOU NEED**

### To make this work, you need:

1. **OpenAI API Key**
   - Get from: https://platform.openai.com/api-keys
   - Used for: TTS (voice), STT (transcription), RAG (search), Agent (intelligence)

2. **Database with Sample Data**
   - Run seed script to populate orientation sections & HR knowledge

3. **Simple Question Handler**
   - Remove complicated DB save logic for demo
   - Just: Question → Agent → Answer → Speak

---

## 🎬 **How It SHOULD Work (Simple Demo)**

**User Flow:**

1. **User opens**: `http://localhost:3001/orientation/demo`

2. **AI automatically starts**:
   ```
   AI: "Welcome to your orientation! I'm your AI guide.
        Let's begin with Section 1: Company Overview..."

   [AI speaks section 1 content from database]

   AI: "Any questions about our company overview? I'll wait one minute."
   ```

3. **Employee types or speaks question**:
   ```
   Employee: "What is the vacation policy?"
   ```

4. **AI searches knowledge base and answers**:
   ```
   AI: "Great question! According to our HR policies,
        employees receive 15 days of paid vacation per year,
        plus 10 sick days. You can check the full policy
        in your employee handbook."
   ```

5. **AI continues to next section**:
   ```
   AI: "Now let's move to Section 2: Company Culture..."
   ```

6. **Repeat until all 5 sections done**:
   ```
   AI: "That completes your orientation! Welcome to the team!"
   ```

---

## 🔧 **Technical Architecture (Simplified)**

```
FRONTEND (Browser)
  ├─ AudioPlayer → Plays AI voice
  ├─ VoiceRecorder → Records employee questions
  ├─ WebSocket → Real-time connection
  └─ Transcript → Shows conversation
           ↕
    WebSocket Connection
           ↕
BACKEND (Node.js)
  ├─ OrientationGateway (WebSocket)
  │    ├─ Receives: "submit_question"
  │    └─ Sends: "question_answered" with audio
  │
  ├─ OrientationWorkflow (OpenAI Agent)
  │    ├─ SectionPresenterAgent → Speaks sections
  │    ├─ QuestionHandlerAgent → Answers questions
  │    └─ Uses Tools:
  │         ├─ search_knowledge_base (RAG)
  │         └─ fetch_session_employees
  │
  ├─ VectorStoreService
  │    └─ Searches HR knowledge with embeddings
  │
  ├─ OpenAI TTS
  │    └─ Converts text → audio (MP3)
  │
  └─ OpenAI Whisper (STT)
       └─ Converts voice → text
           ↕
DATABASE (PostgreSQL + pgvector)
  ├─ orientation_sections (5 sections)
  ├─ hr_knowledge_documents (10 docs with embeddings)
  ├─ employees (5 people)
  └─ orientation_sessions
```

---

## 📝 **Next Steps (Priority Order)**

### **Priority 1: Get Data in Database**
```bash
cd backend
npx ts-node prisma/seed.ts
```

### **Priority 2: Add OpenAI API Key**
```bash
# backend/.env
OPENAI_API_KEY=sk-proj-...
```

### **Priority 3: Simplify Question Handler**
Remove database save logic for demo mode:
- Skip session pause/resume for demo
- Call OpenAI Agent directly
- Return answer immediately

### **Priority 4: Auto-Start Sections**
When session starts:
- Fetch all 5 sections from database
- For each section:
  - OpenAI TTS converts section content to audio
  - Send audio URL to frontend
  - Frontend plays audio
  - Wait 60 seconds for questions
  - Move to next section

---

## ❓ **FAQ**

**Q: Why isn't the AI speaking?**
A: TTS plugin needs OpenAI API key. Add `OPENAI_API_KEY` to `.env`

**Q: Why can't I ask questions?**
A: Question handler tries to save to database with "demo" UUID. Need to skip DB for demo mode.

**Q: Where is the orientation content?**
A: In database `orientation_sections` table. Run seed script to populate.

**Q: How does AI know company policies?**
A: Vector search on `hr_knowledge_documents` table with embeddings.

**Q: Why isn't anything auto-playing?**
A: `OrientationController` not implemented yet. This would auto-start the flow.

---

## ✅ **SUCCESS CRITERIA**

You know it's working when:

1. ✅ Open `http://localhost:3001/orientation/demo`
2. ✅ AI voice automatically says: "Welcome to your orientation..."
3. ✅ Type question: "What is the leave policy?"
4. ✅ AI voice answers within 2-3 seconds
5. ✅ AI continues to next section automatically
6. ✅ Completes all 5 sections

---

## 🎯 **THE REAL FIX NEEDED**

**Instead of complicated WebSocket logic:**

```typescript
// SIMPLE VERSION:
async handleQuestion(question: string, sessionId: string) {
  // 1. Use OpenAI Agent to search and answer
  const agent = orientationWorkflow.createQuestionHandlerAgent();
  const response = await agent.run({
    messages: [{ role: 'user', content: question }]
  });

  const answer = response.messages[response.messages.length - 1].content;

  // 2. Convert to speech
  const tts = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const speech = await tts.audio.speech.create({
    model: 'tts-1-hd',
    voice: 'alloy',
    input: answer
  });

  // 3. Save audio file
  const audioPath = `answer_${Date.now()}.mp3`;
  await fs.writeFile(`output/${audioPath}`, speech);

  // 4. Send to frontend
  return {
    answer: answer,
    audioUrl: `/audio/${audioPath}`
  };
}
```

**That's it! Simple and clean.**

---

**Current Status**: Architecture is ready, just needs to wire OpenAI Agent → TTS → WebSocket → Frontend

**ETA**: 30 minutes with OpenAI API key
