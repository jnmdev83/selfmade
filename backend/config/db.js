import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis;

/**
 * Shared PrismaClient singleton for backend services and repositories.
 */
export const prisma =
  globalForPrisma.__selfmadePrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__selfmadePrisma = prisma;
}

export default prisma;
