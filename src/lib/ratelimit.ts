// SEGURANÇA: limitador de tentativas simples (em memória) para login, cadastro,
// reset de senha, criação de pedido etc. Antes não havia limite nenhum, o que
// permitia força bruta de senha e usar o Gmail da loja para spam.
// Obs.: por ser em memória, vale por instância do servidor. Se rodar em várias
// instâncias/serverless, troque por Redis/Upstash mantendo a mesma assinatura.
import 'server-only';

import { headers } from 'next/headers';

type Bucket = { count: number; resetAt: number };

const globalForRL = globalThis as unknown as {
    __rateLimit?: Map<string, Bucket>;
};
const buckets = (globalForRL.__rateLimit ??= new Map<string, Bucket>());

export async function getClientIp() {
    const h = await headers();
    return (
        h.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        h.get('x-real-ip') ||
        'unknown'
    );
}

/** Retorna true se a ação ainda é permitida para a chave informada. */
export async function rateLimit(key: string, limit: number, windowMs: number) {
    const now = Date.now();

    if (buckets.size > 10_000) {
        for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
    }

    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt < now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return true;
    }

    bucket.count++;
    return bucket.count <= limit;
}

/** Atalho: limita por IP + nome da ação. */
export async function rateLimitByIp(
    action: string,
    limit: number,
    windowMs: number,
) {
    const ip = await getClientIp();
    return rateLimit(`${action}:${ip}`, limit, windowMs);
}
