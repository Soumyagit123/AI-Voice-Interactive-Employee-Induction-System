# 📚 Document Management & Vector Database Guide

## 🎯 **Complete Implementation Overview**

This system allows you to upload HR policy documents (PDF, TXT, DOCX) and automatically:
1. Parse and chunk the documents
2. Generate vector embeddings using OpenAI
3. Store in PostgreSQL with pgvector
4. Enable semantic search across all documents
5. AI automatically finds relevant information from the right files

---

## 🏗️ **Architecture**

```
┌──────────────────────────────────────────────────────────────┐
│                     Document Upload Flow                      │
└──────────────────────────────────────────────────────────────┘

1. Upload PDF/TXT/DOCX via UI or CLI
         ↓
2. Parse file content (pdf-parse/mammoth)
         ↓
3. Chunk into 1000-char pieces (200-char overlap)
         ↓
4. Generate embeddings for each chunk (OpenAI)
         ↓
5. Store in PostgreSQL with metadata
         ↓
6. Ready for semantic search!

┌──────────────────────────────────────────────────────────────┐
│                    Question Answering Flow                    │
└──────────────────────────────────────────────────────────────┘

User asks: "How many vacation days do I get?"
         ↓
1. Generate embedding for question
         ↓
2. Vector similarity search across ALL documents
         ↓
3. Find top 3 most relevant chunks
         ↓
4. Extract source file names
         ↓
5. AI generates answer with source citation
         ↓
6. Answer spoken: "According to the Leave Policy..."
```

---

## 🚀 **Three Ways to Upload Documents**

### **Method 1: Admin UI (Recommended)**

1. **Open Admin Panel**
   ```
   http://localhost:3001/admin/documents
   ```

2. **Upload Document**
   - Click "Choose File" and select your policy document
   - Title will auto-fill from filename (you can edit it)
   - Select category (HR Policies, Benefits, Leave, etc.)
   - Optionally add subcategory
   - Click "Upload Document"

3. **Wait for Processing**
   - System will parse, chunk, and vectorize
   - You'll see: "Document uploaded successfully! Created X chunks."

4. **View Documents**
   - Right side shows all uploaded documents
   - See chunk count, category, upload date
   - Delete documents with trash icon

---

### **Method 2: CLI Script**

```bash
cd backend

# Upload a text file
npm run upload-doc -- --file="sample-docs/Leave-Policy.txt" --title="Leave Policy 2024" --category="HR Policies"

# Upload a PDF
npm run upload-doc -- --file="path/to/benefits.pdf" --title="Benefits Guide" --category="Benefits" --subcategory="Health Insurance"

# Upload from anywhere
npm run upload-doc -- --file="/path/to/your/policy.pdf" --title="Remote Work Policy" --category="Remote Work"
```

**Supported file types**: .txt, .md, .pdf, .docx

---

### **Method 3: API (Programmatic)**

```bash
# Using curl
curl -X POST http://localhost:3000/api/documents/upload \
  -F "file=@/path/to/policy.pdf" \
  -F "title=Leave Policy 2024" \
  -F "category=HR Policies" \
  -F "subcategory=Time Off"
```

```javascript
// Using JavaScript/TypeScript
const formData = new FormData();
formData.append('file', fileBlob);
formData.append('title', 'Leave Policy 2024');
formData.append('category', 'HR Policies');

const response = await fetch('http://localhost:3000/api/documents/upload', {
  method: 'POST',
  body: formData,
});
```

---

## 📖 **How It Works - Deep Dive**

### **1. Document Chunking**

Documents are split into overlapping chunks for better context:

```
Document: "Employees get 15 vacation days per year. Sick leave is 10 days..."

Chunk 1 (chars 0-1000): "Employees get 15 vacation days per year. Sick leave..."
Chunk 2 (chars 800-1800): "...leave is 10 days. Parental leave is 16 weeks..."
                         ↑ 200-char overlap
```

**Why overlapping?** Ensures important information near chunk boundaries isn't lost.

---

### **2. Vector Embeddings**

Each chunk is converted to a 1536-dimensional vector using OpenAI's `text-embedding-3-small` model:

```
"Employees get 15 vacation days" → [0.123, -0.456, 0.789, ...]
```

Vectors capture semantic meaning, so:
- "How many vacation days?" matches "15 vacation days per year"
- "PTO policy" matches "paid time off" and "leave policy"

---

### **3. Semantic Search**

When a question is asked:

```sql
-- PostgreSQL with pgvector extension
SELECT *,
  1 - (embedding <=> query_embedding) as similarity
FROM hr_knowledge_documents
WHERE similarity > 0.7
ORDER BY similarity DESC
LIMIT 3
```

**Result**: Top 3 most semantically similar chunks from ANY document!

---

### **4. Source Attribution**

The AI agent:
1. Receives chunks with `[Source: Leave-Policy.txt]` tags
2. Generates answer mentioning the source naturally
3. Returns both answer + source files to frontend

```
User: "How many vacation days?"
AI: "According to the Leave Policy, full-time employees receive
     15-25 vacation days per year based on tenure."
Sources: [Leave-Policy.txt]
```

---

## 🎨 **Admin UI Features**

### **Upload Form**
- ✅ Drag & drop file upload
- ✅ Auto-fill title from filename
- ✅ Category dropdown (8 predefined categories)
- ✅ Optional subcategory
- ✅ Real-time upload progress
- ✅ Success/error notifications

### **Documents List**
- ✅ Grouped by source file
- ✅ Shows chunk count
- ✅ Category tags
- ✅ Upload timestamp
- ✅ Delete functionality
- ✅ Refresh button

### **Info Panel**
- ✅ How it works explanation
- ✅ Processing details
- ✅ Usage instructions

---

## 📊 **Database Schema**

```sql
CREATE TABLE hr_knowledge_documents (
  id UUID PRIMARY KEY,
  title VARCHAR(500),
  content TEXT,
  embedding VECTOR(1536),  -- pgvector extension
  category VARCHAR(100),
  subcategory VARCHAR(100),
  metadata JSONB,           -- { sourceFile, chunkIndex, totalChunks, uploadedAt }
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);

-- Vector similarity index for fast search
CREATE INDEX ON hr_knowledge_documents
USING ivfflat (embedding vector_cosine_ops);
```

---

## 🔧 **API Endpoints**

### **POST /api/documents/upload**
Upload and process a document

**Request:**
```
FormData:
  - file: File (PDF/TXT/DOCX)
  - title: string
  - category: string
  - subcategory?: string
```

**Response:**
```json
{
  "success": true,
  "data": {
    "title": "Leave Policy 2024",
    "chunksCreated": 12,
    "documentIds": ["uuid1", "uuid2", ...],
    "sourceFile": "Leave-Policy.txt"
  }
}
```

---

### **GET /api/documents**
List all uploaded documents

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "sourceFile": "Leave-Policy.txt",
      "title": "Leave Policy 2024",
      "category": "HR Policies",
      "chunks": [
        { "id": "uuid1", "title": "Leave Policy (Part 1/12)" }
      ],
      "uploadedAt": "2024-12-10T10:00:00Z"
    }
  ]
}
```

---

### **DELETE /api/documents/:sourceFile**
Delete all chunks of a document

**Response:**
```json
{
  "success": true,
  "message": "Deleted 12 chunks for document: Leave-Policy.txt"
}
```

---

### **POST /api/documents/search**
Search documents by query

**Request:**
```json
{
  "query": "How many vacation days?",
  "limit": 5
}
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "title": "Leave Policy (Part 2/12)",
      "content": "Full-time employees receive 15 vacation days...",
      "category": "HR Policies",
      "similarity": 0.87,
      "metadata": {
        "sourceFile": "Leave-Policy.txt"
      }
    }
  ]
}
```

---

## 🧪 **Testing the System**

### **Step 1: Upload Sample Document**

```bash
cd backend
npm run upload-doc -- --file="sample-docs/Leave-Policy.txt" --title="Leave Policy 2024" --category="HR Policies"
```

Expected output:
```
📄 Uploading document to vector database...
File: sample-docs/Leave-Policy.txt
Title: Leave Policy 2024
Category: HR Policies

📖 Parsing file...
✅ Parsed 3524 characters

✂️  Chunking document...
✅ Created 5 chunks

🚀 Uploading chunks to vector database...
  ✅ Uploaded chunk 1/5
  ✅ Uploaded chunk 2/5
  ...
  ✅ Uploaded chunk 5/5

🎉 Document uploaded successfully!
```

---

### **Step 2: Ask Questions**

1. Open orientation page:
   ```
   http://localhost:3001/orientation/demo
   ```

2. Say: **"Hello Assistant, how many vacation days do I get?"**

3. AI will respond:
   ```
   "According to the Leave Policy, full-time employees receive
    15 to 25 vacation days per year, depending on your tenure with
    the company."

   📚 Sources: Leave-Policy.txt
   ```

4. Try more questions:
   - "What is the sick leave policy?"
   - "How do I request time off?"
   - "Tell me about parental leave"
   - "What holidays do we get?"

---

### **Step 3: Upload More Documents**

Upload additional policies to build a comprehensive knowledge base:

```bash
# Benefits Guide
npm run upload-doc -- --file="docs/Benefits-Guide.pdf" --title="Benefits Guide 2024" --category="Benefits"

# Remote Work Policy
npm run upload-doc -- --file="docs/Remote-Work.pdf" --title="Remote Work Policy" --category="Remote Work"

# Code of Conduct
npm run upload-doc -- --file="docs/Code-of-Conduct.pdf" --title="Code of Conduct" --category="Code of Conduct"
```

Now the AI can answer questions from multiple documents:
- "What health insurance plans are offered?" → Benefits-Guide.pdf
- "Can I work remotely?" → Remote-Work.pdf
- "What is the vacation policy?" → Leave-Policy.txt

**The AI automatically finds the right document!** 🎯

---

## 💡 **Best Practices**

### **1. Document Organization**

```
✅ GOOD: One policy per file
  - Leave-Policy.pdf
  - Benefits-Guide.pdf
  - Remote-Work-Policy.pdf

❌ BAD: Everything in one file
  - AllPolicies.pdf (too large, hard to maintain)
```

---

### **2. File Naming**

```
✅ GOOD: Descriptive names
  - Leave-Policy-2024.pdf
  - Health-Insurance-Guide.pdf
  - Remote-Work-Guidelines.pdf

❌ BAD: Generic names
  - policy1.pdf
  - document.pdf
  - file.txt
```

---

### **3. Categories**

Use consistent categories across documents:
- **HR Policies**: General HR policies
- **Benefits**: Health, dental, 401k, etc.
- **Leave & Time Off**: Vacation, sick leave, parental leave
- **Code of Conduct**: Behavior, ethics, compliance
- **Compensation**: Salary, bonuses, equity
- **Remote Work**: WFH policies, equipment
- **Training & Development**: Learning, career growth

---

### **4. Document Size**

- ✅ **Optimal**: 1-50 pages per document
- ⚠️ **Large**: 50-200 pages (will create many chunks)
- ❌ **Too Large**: 200+ pages (consider splitting)

**Why?** Each chunk is 1000 characters. A 100-page document might create 200+ chunks, which is still manageable but harder to maintain.

---

## 🐛 **Troubleshooting**

### **Upload fails with "File type not supported"**

**Solution**: Only PDF, TXT, MD, and DOCX are supported. Convert other formats first.

---

### **PDF parsing fails**

**Error**: `PDF parsing failed. Ensure pdf-parse is installed.`

**Solution**:
```bash
cd backend
npm install pdf-parse
```

---

### **DOCX parsing fails**

**Error**: `DOCX parsing failed. Ensure mammoth is installed.`

**Solution**:
```bash
cd backend
npm install mammoth
```

---

### **AI says "I don't have information about that"**

**Possible causes**:
1. Document not uploaded yet
2. Question too vague
3. Similarity threshold too high (0.7)

**Solutions**:
1. Check admin UI - is document listed?
2. Ask more specific questions
3. Lower threshold in `VectorStoreService.ts` line 55:
   ```typescript
   WHERE 1 - (embedding <=> ${embeddingString}::vector) > 0.6  // was 0.7
   ```

---

### **Slow search performance**

**Cause**: Missing vector index

**Solution**:
```sql
-- Create index for faster similarity search
CREATE INDEX IF NOT EXISTS idx_hr_docs_embedding
ON hr_knowledge_documents
USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);
```

---

## 📈 **Scaling Considerations**

### **Small Team (< 100 employees)**
- ✅ Current setup is perfect
- 10-50 documents
- PostgreSQL + pgvector handles this easily

### **Medium Team (100-1000 employees)**
- ✅ Current setup still works
- 50-500 documents
- Consider adding more indexes
- Monitor database performance

### **Large Team (1000+ employees)**
- ⚠️ May need optimization
- 500+ documents
- Consider:
  - Dedicated vector database (Pinecone, Weaviate)
  - Caching layer (Redis)
  - Async processing for uploads
  - CDN for audio files

---

## 🎯 **Next Steps**

1. **Upload your first document**
   ```bash
   npm run upload-doc -- --file="your-policy.pdf" --title="Your Policy" --category="HR Policies"
   ```

2. **Test with questions**
   - Open http://localhost:3001/orientation/demo
   - Ask questions about your uploaded policy

3. **Upload more documents**
   - Build a comprehensive knowledge base
   - Cover all major HR policies

4. **Monitor usage**
   - Check admin UI regularly
   - Delete outdated policies
   - Update documents when policies change

---

## 📚 **Resources**

- **OpenAI Embeddings**: https://platform.openai.com/docs/guides/embeddings
- **pgvector Extension**: https://github.com/pgvector/pgvector
- **pdf-parse Library**: https://www.npmjs.com/package/pdf-parse
- **mammoth Library**: https://www.npmjs.com/package/mammoth

---

## ✅ **Summary**

You now have a complete document management system with:

✅ **3 upload methods** (UI, CLI, API)
✅ **Smart chunking** with overlap
✅ **Vector embeddings** for semantic search
✅ **Automatic source attribution**
✅ **Admin UI** for management
✅ **Real-time voice Q&A** with document references

**Start uploading your HR policies and let the AI assistant help your employees!** 🚀

---

**Created**: December 10, 2025
**Version**: 1.0
**Status**: Production Ready ✅
