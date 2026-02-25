import { getPrismaClient } from './src/core/database/prisma-client';
import { vectorStoreService } from './src/core/services/VectorStoreService';

async function testVectorSearch() {
  const prisma = getPrismaClient();

  console.log('🔍 Testing Vector Search...\n');

  try {
    // Check if documents exist
    console.log('📊 Checking database...');
    const count: any = await prisma.$queryRaw`
      SELECT COUNT(*) as count FROM hr_knowledge_documents
    `;
    console.log(`Total documents in database: ${count[0]?.count || 0}\n`);

    if (count[0]?.count > 0) {
      // Show sample documents
      const samples: any = await prisma.$queryRaw`
        SELECT id, title, category, LENGTH(content) as content_length,
               CASE WHEN embedding IS NOT NULL THEN 'YES' ELSE 'NO' END as has_embedding
        FROM hr_knowledge_documents
        LIMIT 5
      `;
      console.log('📄 Sample documents:');
      samples.forEach((doc: any) => {
        console.log(`  - ${doc.title} (${doc.category}) - ${doc.content_length} chars - Embedding: ${doc.has_embedding}`);
      });
      console.log('');

      // Test vector search
      console.log('🔎 Testing vector search with query: "leave policy"...');
      const results = await vectorStoreService.searchKnowledgeBase('leave policy', 3);

      console.log(`Found ${results.length} results:\n`);

      if (results.length > 0) {
        results.forEach((doc: any, i: number) => {
          console.log(`Result ${i + 1}:`);
          console.log(`  Title: ${doc.title}`);
          console.log(`  Category: ${doc.category}`);
          console.log(`  Similarity: ${doc.similarity}`);
          console.log(`  Content preview: ${doc.content.substring(0, 100)}...`);
          console.log('');
        });
      } else {
        console.log('❌ No results found! This is the issue.');
        console.log('\nPossible causes:');
        console.log('1. Embeddings are NULL in database');
        console.log('2. Similarity threshold too high (0.7)');
        console.log('3. Query embedding generation failed');
      }

      // Test with lower threshold
      console.log('🔎 Testing with lower threshold (0.5)...');
      const queryEmbedding = await vectorStoreService.generateEmbedding('leave policy');
      const embeddingString = `[${queryEmbedding.join(',')}]`;

      const lowThresholdResults: any = await prisma.$queryRaw`
        SELECT
          id,
          title,
          content,
          category,
          1 - (embedding <=> ${embeddingString}::vector) as similarity
        FROM hr_knowledge_documents
        WHERE embedding IS NOT NULL
          AND 1 - (embedding <=> ${embeddingString}::vector) > 0.5
        ORDER BY embedding <=> ${embeddingString}::vector
        LIMIT 3
      `;

      console.log(`Found ${lowThresholdResults.length} results with lower threshold\n`);
      if (lowThresholdResults.length > 0) {
        lowThresholdResults.forEach((doc: any, i: number) => {
          console.log(`  ${i + 1}. ${doc.title} - Similarity: ${doc.similarity}`);
        });
      }

    } else {
      console.log('❌ No documents in database! Upload failed.\n');
    }

  } catch (error) {
    console.error('Error during test:', error);
  } finally {
    await prisma.$disconnect();
  }
}

testVectorSearch();
