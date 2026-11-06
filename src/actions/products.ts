'use server';

import { getProductImageKey, QueryBarCode } from '@/lib/lojabd';
import { rateLimitByIp } from '@/lib/ratelimit';
import { isValidProductId } from '@/utils/security';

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
        grupo: (p.grupo as string | undefined) ?? null,
    }));

    return { success: true, produtos };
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
