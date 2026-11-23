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

// ---------------------------------------------------------------------------
// Quantidade: inteira para unidade; quebrada (até 3 casas) para kg e metro.
// ---------------------------------------------------------------------------

/** Casas decimais aceitas em kg/m (0,001 kg = 1 g; 0,001 m = 1 mm). */
export const QTY_DECIMALS = 3;
export const MAX_QUANTITY = 999;
/** Menor quantidade em kg/m. */
export const MIN_FRACTION_QTY = 0.001;

/** Arredonda para 3 casas (evita 0.1 + 0.2 = 0.30000000000000004). */
export function roundQty(q: number) {
    const f = 10 ** QTY_DECIMALS;
    return Math.round(q * f) / f;
}

/** true se tem no máximo 3 casas decimais. */
function hasValidDecimals(q: number) {
    return Math.abs(roundQty(q) - q) < 1e-9;
}

/** Aceita quantidade quebrada? (kg e metro sim; unidade não). */
export function allowsFraction(unit: Unidade) {
    return unit !== 'UN';
}

/** Quantidade válida para a unidade (formato; não confere estoque). */
export function isValidQuantity(q: unknown, unit: Unidade): q is number {
    if (typeof q !== 'number' || !Number.isFinite(q)) return false;
    if (q > MAX_QUANTITY) return false;
    if (!allowsFraction(unit)) return Number.isInteger(q) && q >= 1;
    return q >= MIN_FRACTION_QTY && hasValidDecimals(q);
}

/** Valor da linha em centavos (preço unitário x quantidade). */
export function lineTotalCents(unitPrice: number, qty: number) {
    return Math.round(Math.round(unitPrice * 100) * qty);
}

const numberFmt =new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

/** "3 unidades", "1 unidade", "20,087 kg", "5 m". */
export function formatQuantity(qty: number, unit: Unidade) {
    const n = Number(qty) || 0;
    if (unit === 'UN') return `${numberFmt.format(n)} unidade${n === 1 ? '' : 's'}`;
    return `${numberFmt.format(n)} ${unitShort(unit)}`;
}
