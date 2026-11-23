// SEGURANÇA: helpers usados nas correções de segurança.

import { isValidQuantity } from './units';

/** Escapa texto antes de colocar dentro do HTML dos e-mails (evita HTML injection). */
export function escapeHtml(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Só aceita redirecionamento para caminhos internos ("/algo").
 * Bloqueia "https://site-malicioso", "//site", "/\\site" e "javascript:".
 */
export function safeRedirect(value: string | null | undefined, fallback = '/') {
    if (!value) return fallback;
    if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\'))
        return fallback;
    return value;
}

export function isValidEmail(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.length <= 254 &&
        /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(value)
    );
}

/** Código de barras / id de produto: só letras, números, - e _. */
export function isValidProductId(value: unknown): value is string {
    return typeof value === 'string' && /^[\w-]{1,64}$/.test(value);
}

export const MAX_CART_ITEMS = 50;
export const MAX_ITEM_QUANTITY = 999;

export type SafeCartItem = { productId: string; quantity: number; id: string };

/**
 * SEGURANÇA: o carrinho vem do cliente. Antes ele era assinado/salvo como veio,
 * aceitando quantidade negativa, fracionária, NaN, ids arbitrários etc.
 * Retorna null se qualquer item for inválido.
 */
export function normalizeCart(cart: unknown): SafeCartItem[] | null {
    if (!Array.isArray(cart) || cart.length > MAX_CART_ITEMS) return null;

    const seen = new Set<string>();
    const result: SafeCartItem[] = [];

    for (const item of cart) {
        if (!item || typeof item !== 'object') return null;
        const { productId, quantity, id } = item as Record<string, unknown>;

        if (!isValidProductId(productId)) return null;
        // Formato geral: positivo, até 3 casas (kg/m podem ser quebrados).
        // Se o produto é por UNIDADE (inteiro) é conferido onde a unidade
        // do produto é conhecida (estoque / criação do pedido).
        if (
            typeof quantity !== 'number' ||
            !isValidQuantity(quantity, 'KG') ||
            quantity > MAX_ITEM_QUANTITY
        )
            return null;
        if (seen.has(productId)) return null;
        seen.add(productId);

        result.push({
            productId,
            quantity,
            id: typeof id === 'string' && id.length <= 64 ? id : productId,
        });
    }

    return result;
}
