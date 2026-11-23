'use server';

import { normalizeUnit } from '@/utils/units';
import {
    getProductImageKey,
    getProductImageKeys,
    QueryBarCode,
    QueryBarCodeCached,
} from '@/lib/lojabd';
import { rateLimitByIp } from '@/lib/ratelimit';
import { isValidProductId } from '@/utils/security';
import { getRecommendations } from '@/lib/recommendations';

// SEGURANÇA: versões públicas (chamadas pelo navegador) das consultas de
// produto. Só recebem o código de barras validado, nunca token/retry, e só
// devolvem os campos que a tela usa.

export async function FetchProductByBarcode(productId: string) {
    if (!isValidProductId(productId)) return { success: false, produtos: [] };
    if (!(await rateLimitByIp('product', 300, 60 * 1000)))
        return { success: false, produtos: [] };

    const res = await QueryBarCode({ key: productId });
    if (!res.success) return { success: false, produtos: [] };

    const produtos = ((res.data as any)?.produtos ?? []).map((p: any) => ({
        codItem: p.codItem,
        descricao: p.descricao,
        valorminimo: p.valorminimo,
        valor: p.valor,
        codbarra: p.codbarra,
        qtddisponivel: p.qtddisponivel,
        fabricante: p.fabricante,
        unidade: normalizeUnit(p.unidade),
        grupo: (p.grupo as string | undefined) ?? null,
    }));

    return { success: true, produtos };
}

/** Máximo de produtos por chamada de FetchProductsSummary. */
const MAX_SUMMARY_ITEMS = 10;

export type ProductSummary = {
    code: string;
    codItem: string;
    name: string;
    price: number;
    image: string;
    unidade?: string;
    /** Quantidade disponível (para a tarja de estoque). */
    estoque: number;
};

/**
 * PERFORMANCE: "Visitados Recentemente" chamava FetchProductByBarcode +
 * FetchProductImage para CADA produto (até 20 invocações de função por
 * visita à página inicial). Agora é uma chamada só, com cache da API.
 */
export async function FetchProductsSummary(
    productIds: string[],
): Promise<ProductSummary[]> {
    if (!Array.isArray(productIds)) return [];

    const ids = [
        ...new Set(
            productIds
                .filter((id) => typeof id === 'string' && isValidProductId(id))
                .slice(0, MAX_SUMMARY_ITEMS),
        ),
    ];
    if (ids.length === 0) return [];
    if (!(await rateLimitByIp('product-summary', 60, 60 * 1000))) return [];

    const found = await Promise.all(
        ids.map(async (id) => {
            const res = await QueryBarCodeCached({ key: id }).catch(() => null);
            return res?.success ? (res.data?.produtos?.[0] ?? null) : null;
        }),
    );
    const produtos = found.filter((p) => p !== null);

    const images = await getProductImageKeys(
        produtos.map((p: any) => ({
            codbarra: p.codbarra,
            descricao: p.descricao,
            grupo: p.grupo ?? null,
        })),
    );

    return produtos.map((p: any, i) => ({
        code: String(p.codbarra),
        codItem: String(p.codItem ?? p.codbarra),
        name: p.descricao,
        price: p.valorminimo,
        image: images[i],
        unidade: normalizeUnit(p.unidade),
        estoque: Number(p.qtddisponivel) || 0,
    }));
}

export async function FetchProductImage(
    codbarra: string | null | undefined,
    descricao: string,
    grupo?: string | null,
) {
    if (typeof descricao !== 'string' || descricao.length > 300)
        return '/images/default_product.png';

    const safeCode =
        codbarra != null && isValidProductId(String(codbarra))
            ? String(codbarra)
            : null;

    // Grupo vem do navegador: só aceita texto curto; senão consulta pela API.
    const safeGroup =
        grupo === null || (typeof grupo === 'string' && grupo.length <= 100)
            ? grupo
            : undefined;

    return getProductImageKey(safeCode, descricao, safeGroup);
}

/**
 * "Talvez você goste" da página do produto: mistura o grupo do produto com
 * os grupos dos vistos recentemente (ver lib/recommendations.ts).
 * Uma chamada só, com as consultas da API em cache.
 */
export async function FetchRecommendations(
    currentCode: string,
    historyCodes: string[],
): Promise<ProductSummary[]> {
    if (!isValidProductId(currentCode)) return [];
    if (!(await rateLimitByIp('product-recommendations', 60, 60 * 1000)))
        return [];

    const history = Array.isArray(historyCodes)
        ? historyCodes
              .filter((id) => typeof id === 'string' && isValidProductId(id))
              .slice(0, MAX_SUMMARY_ITEMS)
        : [];

    const produtos = await getRecommendations(currentCode, history).catch(
        (err) => {
            console.error('Erro ao montar "Talvez você goste":', err);
            return [];
        },
    );
    if (produtos.length === 0) return [];

    const images = await getProductImageKeys(
        produtos.map((p: any) => ({
            codbarra: String(p.codbarra),
            descricao: p.descricao,
            grupo: p.grupo ?? null,
        })),
    );

    return produtos.map((p: any, i) => ({
        code: String(p.codbarra),
        codItem: String(p.coditem ?? p.codItem ?? p.codbarra),
        name: p.descricao,
        price: p.valorminimo,
        image: images[i],
        unidade: normalizeUnit(p.unidade),
        estoque: Number(p.qtddisponivel) || 0,
    }));
}
