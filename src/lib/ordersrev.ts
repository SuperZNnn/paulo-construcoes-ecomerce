import { Redis } from '@upstash/redis';

/**
 * "Versão" dos pedidos no Redis (Upstash). Toda escrita em Order soma 1 (ver
 * a extensão em prisma.ts, nos dois projetos, que usam o MESMO Redis). Quem
 * consulta o painel lê só esta chave e vai ao Postgres apenas quando a
 * versão mudou, então o Neon não acorda a cada checagem.
 *
 * Sem UPSTASH_REDIS_REST_URL/TOKEN, ou se o Redis falhar, tudo funciona como
 * antes (consulta direta ao banco).
 */
const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

const globalForRedis = globalThis as unknown as { __redis?: Redis | null };
const redis =
    (globalForRedis.__redis ??= url && token ? new Redis({ url, token }) : null);

const REV_KEY = 'orders:rev';

/** Soma 1 na versão dos pedidos. Nunca lança: o pedido já foi gravado. */
export async function bumpOrdersRev(): Promise<void> {
    if (!redis) return;
    try {
        await redis.incr(REV_KEY);
    } catch (err) {
        console.error('[ordersrev] falha ao atualizar versão', err);
    }
}

/**
 * Devolve o valor guardado para `key` se ainda for da versão atual dos
 * pedidos; senão roda `compute` (banco), guarda e devolve. Redis fora do ar =
 * sempre `compute`.
 */
export async function cachedByOrdersRev<T>(
    key: string,
    compute: () => Promise<T>,
    ttlSeconds = 300,
): Promise<T> {
    if (!redis) return compute();

    let rev: number | null = null;
    try {
        rev = Number((await redis.get<number>(REV_KEY)) ?? 0);
        const hit = await redis.get<{ rev: number; value: T }>(key);
        if (hit && hit.rev === rev) return hit.value;
    } catch (err) {
        console.error('[ordersrev] falha ao ler', err);
        return compute();
    }

    // `rev` foi lido ANTES de consultar o banco: se algo mudar no meio, o
    // valor fica com versão velha e é recalculado na próxima checagem.
    const value = await compute();
    try {
        await redis.set(key, { rev, value }, { ex: ttlSeconds });
    } catch {
        // sem cache desta vez
    }
    return value;
}
