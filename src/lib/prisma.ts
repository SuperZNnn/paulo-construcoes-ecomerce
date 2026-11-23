import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

const globalForPrisma = globalThis as unknown as {
    prisma: PrismaClient | undefined;
};

function createPrismaClient() {
    const pool = new Pool({ connectionString: `${process.env.DATABASE_URL}` });
    return new PrismaClient({
        adapter: new PrismaPg(pool),
        log: ['error'],
    });
}

// Guarda o client no globalThis para não criar um Pool de conexões novo a cada
// recarga do módulo.
export const prisma = globalForPrisma.prisma ?? createPrismaClient();
globalForPrisma.prisma = prisma;
