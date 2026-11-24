'use server';

import { prisma } from '@/lib/prisma';
import { rateLimitByIp } from '@/lib/ratelimit';

/**
 * Status atual do pedido, para a página do pedido se atualizar sozinha
 * quando o admin autoriza ou quando o pagamento é confirmado.
 *
 * SEGURANÇA: exige a chave do pedido (a mesma do link do e-mail), então não
 * dá para consultar pedidos de outras pessoas só pelo id.
 * PERFORMANCE: consulta só `status` e `itemsAdjustedAt` (quando a loja
 * alterou os itens por falta de estoque).
 */
export async function GetOrderStatus(orderId: string, cancelKey: string) {
    if (
        typeof orderId !== 'string' ||
        typeof cancelKey !== 'string' ||
        orderId.length > 100 ||
        cancelKey.length > 200
    )
        return null;

    // A página consulta a cada 10s (6/min); folga para várias abas.
    if (!(await rateLimitByIp('order-status', 30, 60 * 1000))) return null;

    const order = await prisma.order.findUnique({
        where: { id: orderId, cancelKey },
        select: { status: true, itemsAdjustedAt: true },
    });
    if (!order) return null;

    return {
        status: order.status,
        adjustedAt: order.itemsAdjustedAt?.toISOString() ?? null,
    };
}
