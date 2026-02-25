import { getPrismaClient } from './src/core/database/prisma-client';

async function checkContent() {
  const prisma = getPrismaClient();

  try {
    console.log('🔍 Checking actual content stored in database...\n');

    // Get sample documents with their actual content
    const samples: any = await prisma.$queryRaw`
      SELECT
        id,
        title,
        category,
        LENGTH(content) as content_length,
        LEFT(content, 200) as content_preview
      FROM hr_knowledge_documents
      WHERE title LIKE '%Leave Policy%'
      ORDER BY title
      LIMIT 10
    `;

    console.log(`Found ${samples.length} Leave Policy documents:\n`);

    samples.forEach((doc: any, i: number) => {
      console.log(`${i + 1}. ${doc.title}`);
      console.log(`   Content length: ${doc.content_length} chars`);
      console.log(`   Preview: "${doc.content_preview}"`);
      console.log('');
    });

    if (samples.length > 0) {
      const avgLength = samples.reduce((sum: number, doc: any) => sum + parseInt(doc.content_length), 0) / samples.length;
      console.log(`📊 Average content length: ${avgLength} chars`);

      const emptyDocs = samples.filter((doc: any) => parseInt(doc.content_length) < 50);
      if (emptyDocs.length > 0) {
        console.log(`⚠️  ${emptyDocs.length} documents have very little content (< 50 chars)`);
        console.log('   This explains why the AI cannot answer - the content is missing or garbled!');
      }
    }

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkContent();
