import { getPrismaClient } from './src/core/database/prisma-client';

async function verifyTxtUpload() {
  const prisma = getPrismaClient();

  try {
    console.log('🔍 Checking TXT file upload...:\n');

    // Get documents from LEAVE POLICY.txt
    const samples: any = await prisma.$queryRaw`
      SELECT
        id,
        title,
        category,
        LENGTH(content) as content_length,
        LEFT(content, 300) as content_preview,
        metadata
      FROM hr_knowledge_documents
      WHERE title LIKE '%LEAVE POLICY%'
      ORDER BY metadata->>'chunkIndex'
      LIMIT 5
    `;

    console.log(`Found ${samples.length} chunks from LEAVE POLICY.txt:\n`);

    samples.forEach((doc: any, i: number) => {
      console.log(`${i + 1}. ${doc.title}`);
      console.log(`   Content length: ${doc.content_length} chars`);
      console.log(`   Category: ${doc.category}`);
      console.log(`   Preview: "${doc.content_preview}..."`);
      console.log('');
    });

    if (samples.length > 0) {
      const avgLength = samples.reduce((sum: number, doc: any) => sum + parseInt(doc.content_length), 0) / samples.length;
      console.log(`📊 Average content length: ${Math.round(avgLength)} chars`);

      const hasReadableText = samples.every((doc: any) => {
        const preview = doc.content_preview || '';
        // Check if preview contains actual readable words (not binary/metadata)
        return preview.match(/[a-zA-Z]{4,}/g)?.length > 5;
      });

      if (hasReadableText) {
        console.log('✅ Content appears to be readable text (not binary)');
      } else {
        console.log('⚠️  Content may be binary/metadata');
      }
    }

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

verifyTxtUpload();
