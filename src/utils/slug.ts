/**
 * Slug só visual do produto (/produto/[codbarra]/[slug]). Nunca é usado
 * para buscar nada: o produto é sempre identificado pelo código de barras.
 */
export function productSlug(name: unknown): string {
    const slug = String(name ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '') // tira acentos (ç → c, ã → a)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80)
        .replace(/-+$/, '');

    // "og" é a rota da imagem de prévia (/produto/[codbarra]/og).
    return slug && slug !== 'og' ? slug : 'produto';
}

/** Link da página do produto, já com o slug. */
export function productHref(code: unknown, name: unknown): string {
    return `/produto/${encodeURIComponent(String(code ?? ''))}/${productSlug(name)}`;
}
