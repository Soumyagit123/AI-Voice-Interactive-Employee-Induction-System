#!/usr/bin/env node

/**
 * Script to upload HR policy documents to vector database
 *
 * Usage:
 *   npm run upload-doc -- --file="path/to/policy.pdf" --title="Leave Policy" --category="HR Policies"
 *   npm run upload-doc -- --file="path/to/benefits.txt" --title="Benefits Guide" --category="Benefits"
 */

import { vectorStoreService } from '../core/services/VectorStoreService';
import * as fs from 'fs/promises';
import * as path from 'path';
import { parseArgs } from 'util';

interface DocumentChunk {
  title: string;
  content: string;
  chunkIndex: number;
  totalChunks: number;
  sourceFile: string;
  category: string;
  subcategory?: string;
}

/**
 * Chunk text into smaller pieces for better vector search
 * Overlapping chunks help maintain context
 */
function chunkText(text: string, maxChunkSize: number = 1000, overlap: number = 200): string[] {
  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + maxChunkSize, text.length);
    const chunk = text.slice(start, end);
    chunks.push(chunk.trim());
    start += maxChunkSize - overlap; // Overlap for context preservation
  }

  return chunks;
}

/**
 * Parse text file
 */
async function parseTextFile(filePath: string): Promise<string> {
  const content = await fs.readFile(filePath, 'utf-8');
  return content;
}

/**
 * Parse PDF file (requires pdf-parse package)
 */
async function parsePDFFile(filePath: string): Promise<string> {
  try {
    const pdf = require('pdf-parse');
    const dataBuffer = await fs.readFile(filePath);
    const data = await pdf(dataBuffer);
    return data.text;
  } catch (error) {
    console.error('❌ PDF parsing failed. Install pdf-parse: npm install pdf-parse');
    throw error;
  }
}

/**
 * Main upload function
 */
async function uploadDocument(options: {
  file: string;
  title: string;
  category: string;
  subcategory?: string;
}) {
  console.log('📄 Uploading document to vector database...');
  console.log('File:', options.file);
  console.log('Title:', options.title);
  console.log('Category:', options.category);

  // Check file exists
  const filePath = path.resolve(options.file);
  const exists = await fs.access(filePath).then(() => true).catch(() => false);

  if (!exists) {
    throw new Error(`File not found: ${filePath}`);
  }

  // Parse file based on extension
  const ext = path.extname(filePath).toLowerCase();
  let content: string;

  console.log('\n📖 Parsing file...');

  if (ext === '.txt' || ext === '.md') {
    content = await parseTextFile(filePath);
  } else if (ext === '.pdf') {
    content = await parsePDFFile(filePath);
  } else {
    throw new Error(`Unsupported file type: ${ext}. Supported: .txt, .md, .pdf`);
  }

  console.log(`✅ Parsed ${content.length} characters`);

  // Chunk the content
  console.log('\n✂️  Chunking document...');
  const chunks = chunkText(content, 1000, 200);
  console.log(`✅ Created ${chunks.length} chunks`);

  // Upload each chunk with metadata
  console.log('\n🚀 Uploading chunks to vector database...');

  const sourceFile = path.basename(filePath);

  for (let i = 0; i < chunks.length; i++) {
    const chunkTitle = `${options.title} (Part ${i + 1}/${chunks.length})`;
    const metadata = {
      sourceFile,
      chunkIndex: i,
      totalChunks: chunks.length,
      originalTitle: options.title,
      uploadedAt: new Date().toISOString(),
    };

    await vectorStoreService.addDocument(
      chunkTitle,
      chunks[i],
      options.category,
      options.subcategory,
      metadata
    );

    console.log(`  ✅ Uploaded chunk ${i + 1}/${chunks.length}`);
  }

  console.log('\n🎉 Document uploaded successfully!');
  console.log(`Total chunks: ${chunks.length}`);
  console.log(`Category: ${options.category}`);
  console.log(`Source file: ${sourceFile}`);
}

// CLI parsing
const { values } = parseArgs({
  options: {
    file: { type: 'string' },
    title: { type: 'string' },
    category: { type: 'string' },
    subcategory: { type: 'string' },
  },
});

if (!values.file || !values.title || !values.category) {
  console.error('Usage: npm run upload-doc -- --file="path/to/file" --title="Document Title" --category="Category"');
  process.exit(1);
}

uploadDocument({
  file: values.file as string,
  title: values.title as string,
  category: values.category as string,
  subcategory: values.subcategory as string,
}).then(() => {
  console.log('\n✅ Done!');
  process.exit(0);
}).catch((error) => {
  console.error('\n❌ Error:', error.message);
  process.exit(1);
});
