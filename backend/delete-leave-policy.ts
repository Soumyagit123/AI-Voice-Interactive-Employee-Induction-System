import { getPrismaClient } from './src/core/database/prisma-client';

async function deleteLeavePolicy() {
  const prisma = getPrismaClient();

  try {
    console.log('🗑️  Deleting Leave Policy documents with bad content...\n');

    const result: any = await prisma.$executeRaw`
      DELETE FROM hr_knowledge_documents
      WHERE title LIKE '%Leave Policy%'
    `;

    console.log(`✅ Deleted ${result} Leave Policy documents`);
    console.log('💡 Now you can re-upload the PDF with proper text extraction!');

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

deleteLeavePolicy();
