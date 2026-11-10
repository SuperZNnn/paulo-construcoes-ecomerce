import 'server-only';

import { prisma } from '@/lib/prisma';
import { normalizeGroupName, QueryGroupCached } from '@/lib/lojabd';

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
 */
export async function getRankedGroupProducts(
    grupo: string,
): Promise<any[]> {
    if (!grupo) return [];

    const found = await QueryGroupCached({ key: grupo }).catch(() => null);
    if (!found?.success) return [];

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
        .map(({ p }) => ({ ...p, sells: sells.get(String(p.codbarra)) ?? 0 }));
}
