import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';
import { bumpOrdersRev } from '@/lib/ordersrev';

const WRITE_OPS = new Set([
    'create',
    'createMany',
    'createManyAndReturn',
    'update',
    'updateMany',
    'updateManyAndReturn',
    'upsert',
    'delete',
    'deleteMany',
]);

function createPrismaClient() {
    // Poucas conexões e fechadas logo quando ociosas: o Neon só suspende o
    // compute (e para de gastar CU) sem conexões ativas.
    const pool = new Pool({
        connectionString: `${process.env.DATABASE_URL}`,
        max: 5,
        idleTimeoutMillis: 10_000,
    });
    const client = new PrismaClient({
        adapter: new PrismaPg(pool),
        log: ['error'],
    });

    // Toda escrita em Order soma 1 na versão dos pedidos (Redis), que o painel
    // admin usa para saber se há algo novo sem consultar o banco.
    return client.$extends({
        query: {
            order: {
                async $allOperations({ operation, args, query }) {
                    const result = await query(args);
                    if (WRITE_OPS.has(operation)) await bumpOrdersRev();
                    return result;
                },
            },
        },
    });
}

type ExtendedClient = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as {
    prisma: ExtendedClient | undefined;
};

// Guarda o client no globalThis para não criar um Pool de conexões novo a cada
// recarga do módulo.
export const prisma = globalForPrisma.prisma ?? createPrismaClient();
globalForPrisma.prisma = prisma;
