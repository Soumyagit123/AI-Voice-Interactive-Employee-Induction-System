import { getPrismaClient } from './src/core/database/prisma-client';
import { vectorStoreService } from './src/core/services/VectorStoreService';

async function debugSimilarity() {
  const prisma = getPrismaClient();

  try {
    console.log('🔍 Debug Vector Similarity Scores...\n');

    // Generate embedding for query
    const queryEmbedding = await vectorStoreService.generateEmbedding('leave policy');
    const embeddingString = `[${queryEmbedding.join(',')}]`;

    console.log('✅ Generated query embedding');
    console.log(`   Dimension: ${queryEmbedding.length}`);
    console.log(`   First 5 values: [${queryEmbedding.slice(0, 5).join(', ')}...]\n`);

    // Get top 10 results WITHOUT threshold
    const results: any = await prisma.$queryRaw`
      SELECT
        id,
        title,
        category,
        LENGTH(content) as content_length,
        1 - (embedding <=> ${embeddingString}::vector) as similarity
      FROM hr_knowledge_documents
      WHERE embedding IS NOT NULL
      ORDER BY embedding <=> ${embeddingString}::vector
      LIMIT 10
    `;

    console.log(`📊 Top 10 results (no threshold):`);
    console.log('');

    if (results.length === 0) {
      console.log('❌ NO RESULTS AT ALL - embedding column might be corrupted!');
    } else {
      results.forEach((doc: any, i: number) => {
        console.log(`${i + 1}. ${doc.title}`);
        console.log(`   Similarity: ${doc.similarity}`);
        console.log(`   Category: ${doc.category}`);
        console.log(`   Content length: ${doc.content_length} chars`);
        console.log('');
      });

      const maxSimilarity = Math.max(...results.map((r: any) => parseFloat(r.similarity)));
      console.log(`📈 Max similarity score: ${maxSimilarity}`);
      console.log(`⚠️  Current threshold: 0.7`);

      if (maxSimilarity < 0.7) {
        console.log(`\n🔴 PROBLEM: Max similarity (${maxSimilarity}) is below threshold (0.7)`);
        console.log(`💡 Solution: Lower the threshold to ${Math.floor(maxSimilarity * 10) / 10} or below`);
      } else {
        console.log(`\n✅ Similarity scores are good! There might be another issue.`);
      }
    }

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

debugSimilarity();
