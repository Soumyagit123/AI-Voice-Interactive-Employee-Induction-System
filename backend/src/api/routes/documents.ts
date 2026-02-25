import { Router, Request, Response } from 'express';
import multer from 'multer';
import * as path from 'path';
import * as fs from 'fs/promises';
import { vectorStoreService } from '../../core/services/VectorStoreService';
import { getPrismaClient } from '../../core/database/prisma-client';

const router = Router();
const prisma = getPrismaClient();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), 'uploads');
    await fs.mkdir(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit - increased for larger files
  // Accept ALL file types - no filter
});

/**
 * Chunk text into smaller pieces
 */
function chunkText(text: string, maxChunkSize: number = 1000, overlap: number = 200): string[] {
  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + maxChunkSize, text.length);
    const chunk = text.slice(start, end);
    chunks.push(chunk.trim());
    start += maxChunkSize - overlap;
  }

  return chunks;
}

/**
 * Parse file content based on extension
 * Handles ALL file types with graceful fallbacks
 */
async function parseFile(filePath: string): Promise<string> {
  const ext = path.extname(filePath).toLowerCase();

  // Try text-based files first (most reliable)
  if (['.txt', '.md', '.csv', '.json', '.xml', '.html', '.log'].includes(ext)) {
    try {
      return await fs.readFile(filePath, 'utf-8');
    } catch (error) {
      console.warn(`Failed to read as text: ${error}`);
    }
  }

  // Try PDF parsing with fallback to raw text
  if (ext === '.pdf') {
    try {
      // Dynamic import for pdf-parse
      const pdfParse = await import('pdf-parse').then(m => m.default || m);
      const dataBuffer = await fs.readFile(filePath);
      const data = await pdfParse(dataBuffer);
      if (data.text && data.text.trim().length > 0) {
        console.log(`✅ PDF parsed successfully: ${data.text.length} characters`);
        return data.text;
      }
      console.warn('PDF parsed but extracted no text, trying raw read...');
    } catch (error: any) {
      console.warn(`PDF parsing failed: ${error.message}, trying raw extraction...`);
    }

    // Fallback: Try to read PDF as raw text (works for some PDFs)
    try {
      const rawContent = await fs.readFile(filePath, 'utf-8');
      // Extract any readable text from PDF binary
      const textMatches = rawContent.match(/[a-zA-Z0-9\s\.\,\;\:\!\?\-\(\)]{10,}/g);
      if (textMatches && textMatches.length > 0) {
        return textMatches.join(' ');
      }
    } catch (error) {
      console.warn('Raw PDF extraction failed');
    }
  }

  // Try DOCX parsing with fallback
  if (ext === '.docx') {
    try {
      // Dynamic import for mammoth
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ path: filePath });
      if (result.value && result.value.trim().length > 0) {
        console.log(`✅ DOCX parsed successfully: ${result.value.length} characters`);
        return result.value;
      }
    } catch (error: any) {
      console.warn(`DOCX parsing failed: ${error.message}, trying raw extraction...`);
    }
  }

  // For any other file type, try reading as text
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    if (content && content.trim().length > 0) {
      return content;
    }
  } catch (error) {
    console.warn(`Failed to read ${ext} as text: ${error}`);
  }

  // Last resort: read as binary and extract any readable text
  try {
    const buffer = await fs.readFile(filePath);
    const text = buffer.toString('utf-8', 0, Math.min(buffer.length, 1024 * 1024)); // Max 1MB
    // Extract readable ASCII text
    const readable = text.replace(/[^\x20-\x7E\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim();
    if (readable.length > 100) {
      return readable;
    }
  } catch (error) {
    console.warn('Binary extraction failed');
  }

  throw new Error(`Unable to extract text from file: ${path.basename(filePath)}. Please convert to TXT, PDF, or DOCX format.`);
}

/**
 * POST /api/documents/upload
 * Upload a document and chunk it into vector database
 */
router.post('/upload', upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const { title, category, subcategory } = req.body;

    if (!title || !category) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: title, category'
      });
    }

    console.log(`📄 Processing upload: ${req.file.originalname}`);

    // Parse file content
    const content = await parseFile(req.file.path);
    console.log(`✅ Parsed ${content.length} characters`);

    // Chunk the content
    const chunks = chunkText(content, 1000, 200);
    console.log(`✅ Created ${chunks.length} chunks`);

    // Upload chunks to vector database
    const sourceFile = req.file.originalname;
    const documentIds: string[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunkTitle = `${title} (Part ${i + 1}/${chunks.length})`;
      const metadata = {
        sourceFile,
        chunkIndex: i,
        totalChunks: chunks.length,
        originalTitle: title,
        uploadedAt: new Date().toISOString(),
      };

      const result: any = await vectorStoreService.addDocument(
        chunkTitle,
        chunks[i],
        category,
        subcategory,
        metadata
      );

      if (result && result[0]?.id) {
        documentIds.push(result[0].id);
      }

      console.log(`  ✅ Uploaded chunk ${i + 1}/${chunks.length}`);
    }

    // Clean up uploaded file
    await fs.unlink(req.file.path);

    res.json({
      success: true,
      message: 'Document uploaded and processed successfully',
      data: {
        title,
        category,
        subcategory,
        sourceFile,
        chunksCreated: chunks.length,
        documentIds,
      }
    });

  } catch (error: any) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/documents
 * List all documents with their chunks
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const documents: any = await prisma.$queryRaw`
      SELECT
        id,
        title,
        category,
        subcategory,
        metadata,
        created_at,
        LENGTH(content) as content_length
      FROM hr_knowledge_documents
      ORDER BY created_at DESC
    `;

    // Group by source file
    const groupedDocs = documents.reduce((acc: any, doc: any) => {
      const sourceFile = doc.metadata?.sourceFile || 'Unknown';
      if (!acc[sourceFile]) {
        acc[sourceFile] = {
          sourceFile,
          title: doc.metadata?.originalTitle || doc.title,
          category: doc.category,
          subcategory: doc.subcategory,
          chunks: [],
          uploadedAt: doc.metadata?.uploadedAt || doc.created_at,
        };
      }
      acc[sourceFile].chunks.push({
        id: doc.id,
        title: doc.title,
        contentLength: doc.content_length,
      });
      return acc;
    }, {});

    res.json({
      success: true,
      data: Object.values(groupedDocs)
    });

  } catch (error: any) {
    console.error('List documents error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * DELETE /api/documents/:sourceFile
 * Delete all chunks of a document by source file name
 */
router.delete('/:sourceFile', async (req: Request, res: Response) => {
  try {
    const { sourceFile } = req.params;

    const result: any = await prisma.$executeRaw`
      DELETE FROM hr_knowledge_documents
      WHERE metadata->>'sourceFile' = ${sourceFile}
    `;

    res.json({
      success: true,
      message: `Deleted ${result} chunks for document: ${sourceFile}`
    });

  } catch (error: any) {
    console.error('Delete document error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/documents/search
 * Search documents by query
 */
router.post('/search', async (req: Request, res: Response) => {
  try {
    const { query, limit = 5 } = req.body;

    if (!query) {
      return res.status(400).json({
        success: false,
        error: 'Query is required'
      });
    }

    const results = await vectorStoreService.searchKnowledgeBase(query, limit);

    res.json({
      success: true,
      data: results
    });

  } catch (error: any) {
    console.error('Search error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;
