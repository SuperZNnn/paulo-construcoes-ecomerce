// Unidade de venda do produto (campo `unidade` da API da loja).
// UN = unidade, KG = quilo, MT = metro.

export type Unidade = 'UN' | 'KG' | 'MT';

/** Normaliza o valor da API. Qualquer coisa desconhecida vira 'UN'. */
export function normalizeUnit(raw: unknown): Unidade {
    const v = String(raw ?? '')
        .trim()
        .toUpperCase();
    if (v === 'KG') return 'KG';
    if (v === 'MT' || v === 'M') return 'MT';
    return 'UN';
}

/** Unidade guardada em `details` do produto (Json). */
export function unitFromDetails(details: unknown): Unidade {
    return normalizeUnit((details as { unidade?: unknown } | null)?.unidade);
}

/** Abreviação curta: "un", "kg", "m". */
export function unitShort(unit: Unidade) {
    return unit === 'KG' ? 'kg' : unit === 'MT' ? 'm' : 'un';
}

/** Sufixo do preço: "/kg", "/m"; vazio para unidade. */
export function priceSuffix(unit: Unidade) {
    return unit === 'UN' ? '' : `/${unitShort(unit)}`;
}

const numberFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

/** "3 unidades", "1 unidade", "20,087 kg", "5 m". */
export function formatQuantity(qty: number, unit: Unidade) {
    const n = Number(qty) || 0;
    if (unit === 'UN') return `${numberFmt.format(n)} unidade${n === 1 ? '' : 's'}`;
    return `${numberFmt.format(n)} ${unitShort(unit)}`;
}
