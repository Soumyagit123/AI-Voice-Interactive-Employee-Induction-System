# 🚀 Quick Start Guide - Voice AI with Document Upload

## ✅ Complete System Ready!

Your conversational AI system with document management is now fully operational!

---

## 🎯 **How to Use**

### **Step 1: Open the Orientation Page**

```
http://localhost:3001/orientation/demo
```

---

### **Step 2: Upload Your Documents**

1. **Click "Upload Document" button** (top right corner)

2. **Select your file**
   - Supported: PDF, TXT, DOCX
   - Max size: 10MB

3. **Enter document title**
   - Example: "Leave Policy 2024"
   - Auto-fills from filename

4. **Select category**
   - HR Policies
   - Benefits
   - Leave & Time Off
   - Code of Conduct
   - etc.

5. **Click "Upload"**
   - Processing takes 5-30 seconds
   - You'll see success message in transcript
   - Document is now searchable!

---

### **Step 3: Ask Questions with Voice**

1. **Say**: "Hello Assistant, [your question]"

2. **Examples**:
   - "Hello Assistant, how many vacation days do I get?"
   - "Hello Assistant, what is the sick leave policy?"
   - "Hello Assistant, tell me about parental leave"
   - "Hello Assistant, how do I request time off?"

3. **AI responds automatically with voice!**
   - Answers from your uploaded documents
   - Shows source file in transcript
   - Ready for next question immediately

---

## 🔄 **Complete Workflow**

```
┌─────────────────────────────────────────────────────┐
│  1. Upload Document (PDF/TXT/DOCX)                  │
│     ↓                                                │
│  2. System processes & creates vector embeddings    │
│     ↓                                                │
│  3. Success! Document ready for questions           │
│     ↓                                                │
│  4. Say: "Hello Assistant, [question]"              │
│     ↓                                                │
│  5. AI searches all documents automatically         │
│     ↓                                                │
│  6. AI speaks answer with source citation           │
│     ↓                                                │
│  7. Ready for next question!                        │
└─────────────────────────────────────────────────────┘
```

---

## 📝 **Example Session**

### **1. Upload Leave Policy**
```
User: [Clicks "Upload Document"]
User: [Selects "Leave-Policy.pdf"]
User: [Enters title: "Leave Policy 2024"]
User: [Clicks "Upload"]

System: ✅ Document uploaded! "Leave Policy 2024" - 5 chunks created.
        You can now ask questions about it!
```

### **2. Ask Questions**
```
User: "Hello Assistant, how many vacation days do I get?"

AI: "According to the Leave Policy, full-time employees receive
     15 to 25 vacation days per year, depending on your tenure
     with the company."

Transcript: 📚 Sources: Leave-Policy.txt
```

```
User: "Hello Assistant, what about sick leave?"

AI: "The Leave Policy states that employees receive 10 sick days
     per year, which can be used for personal illness, medical
     appointments, or caring for family members."

Transcript: 📚 Sources: Leave-Policy.txt
```

---

## 🎨 **UI Features**

### **Upload Button**
- Located in header (top right)
- Opens modal dialog
- Clean, intuitive interface

### **Upload Modal**
- File selection with validation
- Auto-fill title from filename
- Category dropdown
- Real-time upload status
- Success/error notifications

### **Live Transcript**
- Shows all interactions
- Document upload confirmations
- Questions and answers
- Source file attribution
- Timestamped entries

### **Voice Indicator**
- 🔵 Blue: Listening for "Hello Assistant"
- 🔴 Red: Recording question
- 🟡 Yellow: Processing answer

---

## 📊 **What Happens Behind the Scenes**

### **When You Upload:**
1. File is parsed (PDF→text, DOCX→text)
2. Content chunked into 1000-character pieces
3. Each chunk → OpenAI embedding (vector)
4. Stored in PostgreSQL with pgvector
5. Ready for semantic search!

### **When You Ask:**
1. Question → OpenAI embedding
2. Vector similarity search across ALL documents
3. Find top 3 most relevant chunks
4. Extract source file names
5. AI generates answer using context
6. Text-to-speech (OpenAI TTS)
7. Auto-play audio answer

---

## 💡 **Pro Tips**

### **Upload Multiple Documents**
Upload all your HR policies for comprehensive Q&A:
- Leave Policy
- Benefits Guide
- Remote Work Policy
- Code of Conduct
- Compensation Guidelines

**The AI automatically finds the right document!**

---

### **Ask Specific Questions**
```
✅ GOOD:
- "How many vacation days do I get?"
- "What is the parental leave policy?"
- "How do I request time off?"

❌ TOO VAGUE:
- "Tell me about leave"
- "What are the policies?"
```

---

### **Multi-Document Questions**
Once you have multiple documents, ask cross-document questions:
- "What benefits are available?" → Benefits Guide
- "Can I work remotely?" → Remote Work Policy
- "How many holidays do we get?" → Leave Policy

---

## 🔧 **Troubleshooting**

### **Upload fails**
- Check file format (PDF, TXT, DOCX only)
- Check file size (max 10MB)
- Ensure title is entered
- Check backend is running

### **AI says "I don't have information"**
- Make sure document uploaded successfully
- Check transcript for upload confirmation
- Try more specific question
- Upload more relevant documents

### **Voice not working**
- Allow microphone permission
- Say "Hello Assistant" clearly
- Wait for blue indicator
- Check browser compatibility (Chrome recommended)

---

## 🎯 **Quick Test**

1. ✅ Open http://localhost:3001/orientation/demo
2. ✅ Click "Upload Document"
3. ✅ Upload `sample-docs/Leave-Policy.txt`
4. ✅ Wait for "Document uploaded!" message
5. ✅ Say: "Hello Assistant, how many vacation days?"
6. ✅ Hear AI answer with voice!
7. ✅ See source file in transcript

**If all steps work → System is ready! 🎉**

---

## 📚 **Sample Documents**

Located in `backend/sample-docs/`:
- `Leave-Policy.txt` - Complete leave and vacation policy

**Try uploading your own documents:**
- Company handbooks
- Policy documents
- Training materials
- FAQs
- Guidelines

---

## 🔗 **URLs**

- **Orientation Page**: http://localhost:3001/orientation/demo
- **Admin Panel**: http://localhost:3001/admin/documents
- **Backend API**: http://localhost:3000
- **Backend Health**: http://localhost:3000/health

---

## 🎊 **You're All Set!**

### **Your system now has:**

✅ **Voice Q&A** - "Hello Assistant" wake word
✅ **Document Upload** - UI on orientation page
✅ **Smart Retrieval** - Finds right document automatically
✅ **Source Attribution** - Shows which document answered
✅ **Auto-play Answers** - Speaks responses automatically
✅ **Real-time Updates** - See everything in transcript

---

## 📖 **Need More Details?**

See `DOCUMENT_MANAGEMENT_GUIDE.md` for:
- Complete architecture explanation
- API documentation
- CLI upload methods
- Advanced features
- Scaling considerations

---

**Enjoy your conversational AI assistant! 🤖🎙️**

---

**Created**: December 10, 2025
**Status**: Production Ready ✅
**Version**: 2.0 (with inline upload)
