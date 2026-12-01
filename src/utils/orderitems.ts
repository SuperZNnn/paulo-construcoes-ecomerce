// Itens do pedido x alterações feitas pela loja (falta de estoque).
// ATENÇÃO: arquivo igual no admin e na loja (E-commerce). Mude nos dois.

export type OrderItemData = {
    productId: string;
    quantity: number;
    unitPrice: number;
    /** Estoque do produto quando o cliente criou o pedido (pedidos antigos não têm). */
    stockAtOrder?: number;
};

export type OrderLine = OrderItemData & {
    /** Quantidade que o cliente pediu. */
    originalQuantity: number;
    /** Removido pela loja (não vai ser cobrado nem entregue). */
    removed: boolean;
    /** Quantidade diminuída pela loja. */
    changed: boolean;
};

const asItems = (value: unknown): OrderItemData[] =>
    Array.isArray(value)
        ? value.map((i: any) => ({
              productId: String(i?.productId ?? ''),
              quantity: Number(i?.quantity) || 0,
              unitPrice: Number(i?.unitPrice) || 0,
              ...(typeof i?.stockAtOrder === 'number' &&
              Number.isFinite(i.stockAtOrder)
                  ? { stockAtOrder: i.stockAtOrder }
                  : {}),
          }))
        : [];

/**
 * Junta os itens atuais com os originais. Pedido sem alteração
 * (`itemsOriginal` nulo) volta só com os itens atuais. Itens removidos
 * vêm com `quantity: 0` e `removed: true`, na posição original.
 */
export function orderLines(
    items: unknown,
    itemsOriginal: unknown,
): OrderLine[] {
    const current = asItems(items);
    const original = asItems(itemsOriginal);

    if (original.length === 0)
        return current.map((i) => ({
            ...i,
            originalQuantity: i.quantity,
            removed: false,
            changed: false,
        }));

    const pool = [...current];
    return original.map((orig) => {
        const idx = pool.findIndex((c) => c.productId === orig.productId);
        const now = idx >= 0 ? pool.splice(idx, 1)[0] : undefined;
        const quantity = now?.quantity ?? 0;
        return {
            productId: orig.productId,
            unitPrice: now?.unitPrice ?? orig.unitPrice,
            ...(orig.stockAtOrder !== undefined
                ? { stockAtOrder: orig.stockAtOrder }
                : {}),
            quantity,
            originalQuantity: orig.quantity,
            removed: quantity <= 0,
            changed: quantity > 0 && quantity !== orig.quantity,
        };
    });
}
