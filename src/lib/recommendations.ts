import 'server-only';

import { normalizeGroupName, QueryBarCodeCached } from '@/lib/lojabd';
import { getRankedGroupProducts } from '@/lib/groups';

/** Quantos produtos o "Talvez você goste" mostra. */
export const RECOMMENDATION_COUNT = 15;
/** Máximo de grupos diferentes misturados na lista. */
const MAX_GROUPS = 4;
/** Peso extra do grupo do produto que o cliente está vendo agora. */
const CURRENT_GROUP_BONUS = 2;
/** Dos melhores de cada grupo, quantos ficam sempre no topo (sem embaralhar). */
const FIXED_TOP = 3;

/** Hash simples de texto -> número (semente do embaralhamento). */
function hashString(text: string) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

/** Embaralhamento determinístico (mesma semente = mesma ordem). */
function seededShuffle<T>(items: T[], seed: number): T[] {
    const out = [...items];
    let s = seed || 1;
    const rand = () => {
        // xorshift32
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        return (s >>> 0) / 4294967296;
    };
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/**
 * Divide `total` vagas entre os grupos proporcionalmente ao peso
 * (método do maior resto), respeitando quantos produtos cada grupo tem.
 */
function allocateSlots(
    groups: { weight: number; available: number }[],
    total: number,
) {
    const slots = groups.map(() => 0);
    let remaining = total;

    // Cada grupo com produto ganha pelo menos 1 vaga (enquanto houver).
    groups.forEach((g, i) => {
        if (remaining > 0 && g.available > 0) {
            slots[i] = 1;
            remaining--;
        }
    });

    while (remaining > 0) {
        const open = groups
            .map((g, i) => ({ i, g }))
            .filter(({ g, i }) => slots[i] < g.available);
        if (open.length === 0) break;

        const weightSum = open.reduce((acc, { g }) => acc + g.weight, 0);
        // Grupo mais "atrasado" em relação à sua fatia ideal recebe a vaga.
        const next = open
            .map(({ i, g }) => ({
                i,
                gap:
                    (g.weight / weightSum) * total -
                    slots[i] +
                    g.weight * 1e-6, // desempate: maior peso
            }))
            .sort((a, b) => b.gap - a.gap)[0];
        slots[next.i]++;
        remaining--;
    }

    return slots;
}

/**
 * "Talvez você goste": até 10 produtos misturando
 *  - o GRUPO do produto da página (peso maior), e
 *  - os grupos dos produtos VISTOS RECENTEMENTE (os mais recentes pesam mais).
 *
 * Regras:
 *  1. Peso de cada grupo = soma de 1/(1+posição) de cada produto visto dele
 *     (o visto mais recente vale 1, o seguinte 0,5, depois 0,33...). O grupo
 *     da página ganha +2. Ficam os 4 grupos de maior peso.
 *  2. As 10 vagas são divididas entre os grupos pelo peso (todo grupo com
 *     produto ganha pelo menos 1).
 *  3. Dentro do grupo, a ordem é a mesma das listas da página inicial (mais
 *     vendidos > com estoque). Os 3 primeiros ficam fixos; o resto é
 *     embaralhado com semente no código do produto (cada página mostra
 *     sugestões um pouco diferentes, mas a mesma página não "pula").
 *  4. Fora da lista: o próprio produto, produtos sem estoque e os que o
 *     cliente acabou de ver (já aparecem em "Você viu recentemente").
 *  5. Os grupos são intercalados (um de cada), começando pelo da página.
 *  6. Se faltar produto, completa com o que sobrou de qualquer grupo e, por
 *     último, com os vistos recentemente.
 *
 * Retorna os produtos crus da API (mesmo formato de getRankedGroupProducts).
 */
export async function getRecommendations(
    currentCode: string,
    historyCodes: string[],
): Promise<any[]> {
    const history = [...new Set(historyCodes)]
        .filter((code) => code !== currentCode)
        .slice(0, 10);

    // Grupo de cada produto (consultas com cache de 60s).
    const lookup = async (code: string) => {
        const res = await QueryBarCodeCached({ key: code }).catch(() => null);
        const p = res?.success ? res.data?.produtos?.[0] : null;
        return p ? normalizeGroupName(p.grupo) : '';
    };
    const [currentGroup, ...historyGroups] = await Promise.all([
        lookup(currentCode),
        ...history.map(lookup),
    ]);

    // 1. Peso dos grupos.
    const weights = new Map<string, number>();
    historyGroups.forEach((g, index) => {
        if (!g) return;
        weights.set(g, (weights.get(g) ?? 0) + 1 / (1 + index));
    });
    if (currentGroup)
        weights.set(
            currentGroup,
            (weights.get(currentGroup) ?? 0) + CURRENT_GROUP_BONUS,
        );
    if (weights.size === 0) return [];

    const chosen = [...weights.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_GROUPS);

    // 3/4. Produtos de cada grupo, filtrados e na ordem final do grupo.
    const seen = new Set(history);
    const seed = hashString(currentCode);
    const ranked = await Promise.all(
        chosen.map(([g]) => getRankedGroupProducts(g).catch(() => [])),
    );

    const viewedFallback: any[] = [];
    const pools = ranked.map((list, gi) => {
        const ok = list.filter((p) => {
            const code = String(p.codbarra);
            if (code === currentCode) return false;
            if (!(Number(p.qtddisponivel) > 0)) return false;
            if (seen.has(code)) {
                viewedFallback.push(p);
                return false;
            }
            return true;
        });
        return [
            ...ok.slice(0, FIXED_TOP),
            ...seededShuffle(ok.slice(FIXED_TOP), seed + gi),
        ];
    });

    // 2. Vagas por grupo.
    const slots = allocateSlots(
        chosen.map(([, weight], i) => ({
            weight,
            available: pools[i].length,
        })),
        RECOMMENDATION_COUNT,
    );

    // 5. Intercala os grupos (o da página vem primeiro: tem o maior peso).
    const picked = pools.map((pool, i) => pool.slice(0, slots[i]));
    const result: any[] = [];
    const used = new Set<string>();
    const push = (p: any) => {
        const code = String(p.codbarra);
        if (used.has(code) || result.length >= RECOMMENDATION_COUNT) return;
        used.add(code);
        result.push(p);
    };

    for (let round = 0; result.length < RECOMMENDATION_COUNT; round++) {
        let added = false;
        for (const list of picked) {
            if (round < list.length) {
                push(list[round]);
                added = true;
            }
        }
        if (!added) break;
    }

    // 6. Completa se faltou.
    for (const pool of pools) pool.forEach(push);
    viewedFallback.forEach(push);

    return result;
}
