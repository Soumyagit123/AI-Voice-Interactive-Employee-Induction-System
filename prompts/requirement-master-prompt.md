You are an expert AI architect and engineer.

I want to design a **Realtime OpenAI Voice Agent** that meets the following **HR Orientation Voice Agent requirements** (described below).  
You must produce a **detailed explanation of how the realtime voice agent should work end-to-end**, including:

• Session flow  
• Event handling  
• ASR → Intent parsing → RAG Q&A  
• Tools and integrations  
• Interrupts and wake words  
• Avatar speech behavior  
• Session history and context  
• Audio playback and visual synchronization  
• How real-time voice + visual slides + Q&A will behave  
• Safety, guardrails, and handoffs  

Your description must reference best practices and implementation concepts from the official OpenAI voice agent documentation here:

• https://openai.github.io/openai-agents-js/guides/voice-agents/quickstart/  
• https://openai.github.io/openai-agents-js/guides/voice-agents/build/  
• https://openai.github.io/openai-agents-js/guides/voice-agents/build/#tools  
• https://openai.github.io/openai-agents-js/guides/voice-agents/build/#handoffs  
• https://openai.github.io/openai-agents-js/guides/voice-agents/build/#guardrails  
• https://openai.github.io/openai-agents-js/guides/voice-agents/build/#audio-interruptions  
• https://openai.github.io/openai-agents-js/guides/voice-agents/build/#session-history  
• https://openai.github.io/openai-agents-js/guides/voice-agents/transport/#connecting-over-websocket

You must cite these references in your explanation with brief description of what concept from each doc is being applied (e.g., “as shown in Voice Agents Quickstart: …”).

---

## 📌 **HR Orientation Voice Agent Description**

This agent will:

1. **Act as an autonomous voice presenter**, welcoming new employees and describing a series of orientation sections:
   - Company Overview  
   - Workplace Policies  
   - Leave Policies  
   - Benefits & Compensation  
   - Resources & Support

2. **Present content with synchronized visuals** (slides, video, images, PPT) while narrating aloud using high-quality TTS.

3. **Handle interruptions and wake words** during playback:
   - “Hello Assistant”, “Hey Assistant”, etc., should interrupt audio playback immediately.
   - After interruption, the agent listens for a question.

4. **Collect questions only after all sections are completed**:
   - Provide a 20-second window for voice questions.
   - Use wake words to trigger question capture.

5. **Use a RAG (Retrieval-Augmented Generation) pipeline** for company policy answers:
   - Vector search over embedded HR documents.
   - Return top 3 similar sources with answers grounded in those documents.
   - Show source references visually.

6. **Maintain conversational state**:
   - Track which sections have been completed.
   - Track session history to answer follow-ups appropriately.
   - Track Q&A turns and context.

7. **Provide fallback text input UI** if voice fails.

8. **Conclude session gracefully** when no more questions are asked.

9. **Include an animated avatar (“Pari – HR Assistant”)**:
   - Focus on natural synchronization
   - Face animations and mouth sync matched to TTS

10. **Display real-time UI state**:
    - Listening indicator
    - Speaking indicator
    - Processing indicator
    - Progress bar (0–100%)

---

## 📌 **Prompt Instructions**

When you generate the detailed design, make sure your output covers:

### 1) **Realtime Voice Session Flow**
Explain how the session begins, how audio streaming works, how the agent listens and speaks, and how the system transitions between sections.

Reference:
- Realtime voice agent quickstart: voice session setup  
https://openai.github.io/openai-agents-js/guides/voice-agents/quickstart/

### 2) **Transport Layer**
How the frontend connects over WebSockets to the backend for audio streaming and event handling.

Reference:
- Voice agent transport docs  
https://openai.github.io/openai-agents-js/guides/voice-agents/transport/#connecting-over-websocket

### 3) **Tools & RAG Integration**
Describe how you will implement tools for:
- `query_knowledge_base(question)`
- `get_slide_for_section(sectionName)`

Reference Tools section:
https://openai.github.io/openai-agents-js/guides/voice-agents/build/#tools

### 4) **Handoffs**
Explain how the agent will:
- Hand off audio playback for narration
- Hand off to listening mode
- Hand off to RAG Q&A mode

Reference:
https://openai.github.io/openai-agents-js/guides/voice-agents/build/#handoffs

### 5) **Guardrails**
Explain how you will prevent off-topic responses or policy hallucinations.

Reference:
https://openai.github.io/openai-agents-js/guides/voice-agents/build/#guardrails

### 6) **Audio Interruptions**
Describe how the agent will stop current audio and switch to listening when a wake word is detected.

Reference:
https://openai.github.io/openai-agents-js/guides/voice-agents/build/#audio-interruptions

### 7) **Session History**
Explain how session history is maintained so the agent remembers:
- Which section it is currently in
- What questions have been asked
- Context from previous Q&A

Reference:
https://openai.github.io/openai-agents-js/guides/voice-agents/build/#session-history

---

## 📌 **Deliverables Required in Your Response**

Your output must include:

1. **A detailed architectural overview** for the realtime voice agent based on these requirements.  
2. **A real-time event handling flow** (mic → VAD/wake-word → agent → RAG → TTS → playback).  
3. **A session state design** (how state is stored and passed across turns).  
4. **Tool definitions** with input/output schemas for agent tools.  
5. **Interrupt handling logic** (audio stop + listen mode + action routing).  
6. **Handoff logic** between narration, listening, and RAG answering.  
7. **Guardrail rules** to keep policy answers safe.  
8. **Integration plan** with your existing knowledgebase + avatar + UI.  
9. **Example JSON event sequence** for a full orientation session (including questions).  
10. **Code reference snippets** (JS + Node + Realtime API) using the linked docs.

---

## 📌 Context

You already have two separate voice agents working.  
This design must unify them into a reusable realtime system that:

- Narrates full content in sequence
- Interrupts for questions
- Contextual answers from RAG
- Uses the openAI Agents SDK + Realtime API
- Has slide visuals synchronized
- Has an avatar (Pari)

Use the linked OpenAI documentation as *the primary source* for how voice agents are implemented.

---

## 📌 Important

When you write code examples or architecture diagrams, always **cite which specific documentation link or pattern you followed** (e.g., “Using concept from: https://openai.github.io/openai-agents-js/guides/voice-agents/build/#audio-interruptions”).

Begin.

