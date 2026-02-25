import { getPrismaClient } from '../database/prisma-client';
import OpenAI from 'openai';

/**
 * Service for vector store operations (RAG) using Prisma ORM
 */
export class VectorStoreService {
  private _openai: OpenAI | null = null;
  private prisma = getPrismaClient();

  private get openai(): OpenAI {
    if (!this._openai) {
      this._openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
    }
    return this._openai;
  }

  /**
   * Generate embedding for text
   */
  async generateEmbedding(text: string): Promise<number[]> {
    const response = await this.openai.embeddings.create({
      model: 'text-embedding-3-small',
      input: text,
    });

    return response.data[0].embedding;
  }

  /**
   * Search knowledge base with semantic similarity
   * Uses PostgreSQL pgvector extension for similarity search
   */
  async searchKnowledgeBase(query: string, limit: number = 5) {
    try {
      // Generate embedding for query
      const queryEmbedding = await this.generateEmbedding(query);

      // Use raw SQL for vector similarity search with pgvector
      const embeddingString = `[${queryEmbedding.join(',')}]`;

      const results = await this.prisma.$queryRaw`
        SELECT
          id,
          title,
          content,
          category,
          subcategory,
          metadata,
          1 - (embedding <=> ${embeddingString}::vector) as similarity
        FROM hr_knowledge_documents
        WHERE embedding IS NOT NULL
          AND 1 - (embedding <=> ${embeddingString}::vector) > 0.15
        ORDER BY embedding <=> ${embeddingString}::vector
        LIMIT ${limit}
      `;

      return results;
    } catch (error) {
      console.error('Vector search error:', error);
      return [];
    }
  }

  /**
   * Add document to knowledge base
   */
  async addDocument(
    title: string,
    content: string,
    category: string,
    subcategory?: string,
    metadata?: Record<string, any>
  ) {
    // Generate embedding
    const embedding = await this.generateEmbedding(content);
    const embeddingString = `[${embedding.join(',')}]`;

    // Insert into database using raw SQL for vector type
    // Note: We exclude the 'embedding' column from RETURNING to avoid Prisma deserialization error
    const result = await this.prisma.$queryRaw`
      INSERT INTO hr_knowledge_documents (title, content, embedding, category, subcategory, metadata)
      VALUES (
        ${title},
        ${content},
        ${embeddingString}::vector,
        ${category},
        ${subcategory || null},
        ${metadata ? JSON.stringify(metadata) : null}::jsonb
      )
      RETURNING id, title, content, category, subcategory, metadata, created_at, updated_at
    `;

    return result;
  }

  /**
   * Get relevant context for question answering
   */
  async getRelevantContext(question: string, maxResults: number = 3): Promise<string> {
    const results: any = await this.searchKnowledgeBase(question, maxResults);

    if (results.length === 0) {
      return 'No relevant information found in the knowledge base.';
    }

    return results
      .map((doc: any) => `${doc.title}: ${doc.content}`)
      .join('\n\n');
  }
}

export const vectorStoreService = new VectorStoreService();
