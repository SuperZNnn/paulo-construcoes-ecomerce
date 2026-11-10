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

// Antes o client nunca era guardado no globalThis: cada recarga do módulo
// criava um Pool de conexões novo (vazando conexões com o banco).
export const prisma = globalForPrisma.prisma ?? createPrismaClient();
globalForPrisma.prisma = prisma;
