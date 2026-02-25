/**
 * Prisma Client for Voice Podcast AI
 *
 * Provides a singleton Prisma client instance for database operations
 * Following the pattern from HR-Copilot-Agent
 */

import { PrismaClient } from '@prisma/client';

let prisma: PrismaClient | null = null;

/**
 * Get or create Prisma client instance with proper connection pooling
 *
 * IMPORTANT: For Supabase, use Transaction mode pooling (port 6543) for better connection management
 * - Session mode (port 5432): Limited connections (~15-20), maintains session state
 * - Transaction mode (port 6543): More connections (~200+), better for serverless
 *
 * Connection String Examples:
 * - Session mode: postgresql://user:pass@db.xxx.supabase.co:5432/postgres
 * - Transaction mode: postgresql://user:pass@db.xxx.supabase.co:6543/postgres?pgbouncer=true
 */
export const getPrismaClient = (): PrismaClient => {
  if (!prisma) {
    // Parse DATABASE_URL to check for pooling configuration
    const databaseUrl = process.env.DATABASE_URL;
    const isSessionMode = databaseUrl?.includes(':5432');
    const isTransactionMode = databaseUrl?.includes(':6543');

    if (isSessionMode) {
      console.warn('[Prisma] WARNING: Using Session mode (port 5432). Consider switching to Transaction mode (port 6543) for better connection management.');
      console.warn('[Prisma] To fix: Change DATABASE_URL port from 5432 to 6543 and add ?pgbouncer=true');
    }

    prisma = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
      // For PgBouncer transaction mode, keep connection pool small and timeout low
      // Connections are automatically released after each transaction in pgbouncer mode
    });

    console.log('[Prisma] Client initialized for Voice Podcast AI');
    console.log('[Prisma] Connection mode:', isSessionMode ? 'Session (port 5432)' : isTransactionMode ? 'Transaction (port 6543 - PgBouncer)' : 'Direct Connection');
    if (isTransactionMode) {
      console.log('[Prisma] PgBouncer transaction mode detected - connections will be released automatically after each query');
    }

    // For transaction mode, test the connection immediately to fail fast
    if (isTransactionMode) {
      prisma.$connect().catch(err => {
        console.error('[Prisma] Failed to connect to database:', err.message);
      });
    }
  }

  return prisma;
};

/**
 * Close Prisma client connection
 */
export const closePrismaClient = async (): Promise<void> => {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
    console.log('[Prisma] Client disconnected');
  }
};

/**
 * Execute raw SQL query (for vector search and custom queries)
 */
export const executeRawQuery = async <T = any>(query: string, params: any[] = []): Promise<T[]> => {
  const client = getPrismaClient();
  return client.$queryRawUnsafe<T[]>(query, ...params);
};

export default getPrismaClient;
