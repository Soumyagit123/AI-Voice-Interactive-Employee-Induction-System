import { getPrismaClient } from './src/core/database/prisma-client';

async function checkEmbeddings() {
  const prisma = getPrismaClient();

  try {
    console.log('🔍 Checking embeddings in database...\n');

    // Count total documents
    const totalCount: any = await prisma.$queryRaw`
      SELECT COUNT(*) as count FROM hr_knowledge_documents
    `;
    console.log(`📊 Total documents: ${totalCount[0]?.count || 0}`);

    // Count documents with embeddings
    const withEmbeddings: any = await prisma.$queryRaw`
      SELECT COUNT(*) as count FROM hr_knowledge_documents
      WHERE embedding IS NOT NULL
    `;
    console.log(`✅ Documents with embeddings: ${withEmbeddings[0]?.count || 0}`);

    // Count documents without embeddings
    const withoutEmbeddings: any = await prisma.$queryRaw`
      SELECT COUNT(*) as count FROM hr_knowledge_documents
      WHERE embedding IS NULL
    `;
    console.log(`❌ Documents without embeddings: ${withoutEmbeddings[0]?.count || 0}\n`);

    // Show sample documents without embeddings
    if (parseInt(withoutEmbeddings[0]?.count || 0) > 0) {
      console.log('📄 Sample documents WITHOUT embeddings:');
      const samples: any = await prisma.$queryRaw`
        SELECT id, title, category, LENGTH(content) as content_length
        FROM hr_knowledge_documents
        WHERE embedding IS NULL
        LIMIT 10
      `;
      samples.forEach((doc: any, i: number) => {
        console.log(`  ${i + 1}. ${doc.title} (${doc.category}) - ${doc.content_length} chars`);
      });
      console.log('');
    }

    // Show sample documents with embeddings
    if (parseInt(withEmbeddings[0]?.count || 0) > 0) {
      console.log('✅ Sample documents WITH embeddings:');
      const samples: any = await prisma.$queryRaw`
        SELECT id, title, category, LENGTH(content) as content_length
        FROM hr_knowledge_documents
        WHERE embedding IS NOT NULL
        LIMIT 10
      `;
      samples.forEach((doc: any, i: number) => {
        console.log(`  ${i + 1}. ${doc.title} (${doc.category}) - ${doc.content_length} chars`);
      });
      console.log('');
    }

    // Decision
    if (parseInt(withoutEmbeddings[0]?.count || 0) > 0) {
      console.log('⚠️  ISSUE FOUND: Some documents are missing embeddings!');
      console.log('');
      console.log('💡 Recommended actions:');
      console.log('   1. Delete all documents and re-upload, OR');
      console.log('   2. Generate embeddings for existing documents');
    } else {
      console.log('✅ All documents have embeddings! Vector search should work.');
    }

  } catch (error) {
    console.error('Error checking embeddings:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkEmbeddings();
