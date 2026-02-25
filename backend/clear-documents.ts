import { getPrismaClient } from './src/core/database/prisma-client';

async function clearDocuments() {
  const prisma = getPrismaClient();

  try {
    console.log('🗑️  Clearing all documents from database...');

    const result: any = await prisma.$executeRaw`
      DELETE FROM hr_knowledge_documents
    `;

    console.log(`✅ Deleted ${result} documents`);
    console.log('💡 You can now re-upload your documents with embeddings working correctly!');

  } catch (error) {
    console.error('Error clearing documents:', error);
  } finally {
    await prisma.$disconnect();
  }
}

clearDocuments();
