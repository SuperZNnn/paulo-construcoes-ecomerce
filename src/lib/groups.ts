import 'server-only';

import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { normalizeGroupName, QueryGroup } from '@/lib/lojabd';

/** Tempo (s) que a lista ordenada de cada grupo fica em cache. */
const GROUP_CACHE_SECONDS = 300;

/** Só os campos que a loja usa (a API manda muito mais coisa por produto). */
const slim = (p: any, sells: number) => ({
    coditem: p.coditem ?? p.codItem ?? null,
    codItem: p.codItem ?? p.coditem ?? null,
    codbarra: p.codbarra,
    descricao: p.descricao,
    valorminimo: p.valorminimo,
    valor: p.valor,
    qtddisponivel: p.qtddisponivel,
    unidade: p.unidade,
    grupo: p.grupo ?? null,
    sells,
});

/** "MATERIAL ELETRICO" -> "Material eletrico" */
export const groupTitle = (grupo: string) =>
    grupo.charAt(0) + grupo.slice(1).toLowerCase();

/** Link da página do grupo: /grupo/material%20eletrico */
export const groupHref = (grupo: string) =>
    `/grupo/${encodeURIComponent(grupo.toLowerCase())}`;

/**
 * Produtos do grupo (campos crus da API + `sells`), nesta ordem:
 *  1. vendidos na loja online (maior `sells` primeiro);
 *  2. com estoque disponível;
 *  3. o restante.
 * `grupo` deve estar normalizado (normalizeGroupName).
 *
 * PERFORMANCE (CPU na Vercel): o resultado JÁ ORDENADO e enxuto fica em cache
 * por grupo. Antes, cada uso (página inicial, página do grupo e cada
 * "Talvez você goste") relia a resposta crua da API (até 500 produtos com
 * todos os campos), filtrava, consultava o banco e ordenava de novo.
 */
export async function getRankedGroupProducts(
    grupo: string,
): Promise<any[]> {
    if (!grupo) return [];
    return rankedGroupCached(grupo).catch(() => []);
}

class GroupQueryFailed extends Error {}

const rankedGroupCached = unstable_cache(
    async (grupo: string) => {
        const list = await rankGroupProducts(grupo);
        // Falha da API não fica em cache (tenta de novo na próxima visita).
        if (list === null) throw new GroupQueryFailed();
        return list;
    },
    ['loja-grupo-ranked'],
    { revalidate: GROUP_CACHE_SECONDS, tags: ['loja-produtos'] },
);

async function rankGroupProducts(grupo: string): Promise<any[] | null> {
    const found = await QueryGroup({ key: grupo }).catch(() => null);
    if (!found?.success) return null;

    // A API filtra por "parte do nome": mantém só o grupo exato.
    const produtos: any[] = (found.data?.produtos ?? []).filter(
        (p: any) => p?.codbarra && normalizeGroupName(p?.grupo) === grupo,
    );
    if (produtos.length === 0) return [];

    const sold = await prisma.products.findMany({
        where: {
            code: { in: produtos.map((p) => String(p.codbarra)) },
            sells: { gt: 0 },
        },
        select: { code: true, sells: true },
    });
    const sells = new Map(sold.map((p) => [p.code, p.sells]));

    const rank = (p: any): [number, number] => {
        const s = sells.get(String(p.codbarra));
        if (s) return [0, -s];
        return [Number(p.qtddisponivel) > 0 ? 1 : 2, 0];
    };

    // sort é estável: dentro do mesmo nível mantém a ordem da API.
    return produtos
        .map((p) => ({ p, r: rank(p) }))
        .sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1])
        .map(({ p }) => slim(p, sells.get(String(p.codbarra)) ?? 0));
}
