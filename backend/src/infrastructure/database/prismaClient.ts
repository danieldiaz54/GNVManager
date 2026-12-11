import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  __gnvPrismaClient?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.__gnvPrismaClient ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

globalForPrisma.__gnvPrismaClient = prisma;

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
