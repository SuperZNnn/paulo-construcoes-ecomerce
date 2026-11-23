// Ordenação da busca por PALAVRAS, na ordem em que foram digitadas.
//
// Ex.: busca "fio flexivel", banco com "FIO FLEX" e "CABO FLEXIVEL".
// A 1ª palavra ("fio") pesa mais que a 2ª ("flexivel"), então "FIO FLEX" vem
// antes de "CABO FLEXIVEL". Abreviação dos dois lados também conta:
// "flex" (no banco) casa com "flexivel" (na busca) e vice-versa.

export function normalizeText(text: string) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/ç/g, 'c');
}

export function splitWords(text: string) {
    return normalizeText(text)
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
}

/** Menor pedaço que conta como abreviação ("fl" não, "fle" sim). */
const MIN_ABBR = 3;

/** Quantas letras do início de cada palavra também valem na busca. */
export const PREFIX_LEN = 4;

/** As 4 primeiras letras da palavra (ou ela toda, se for menor). */
export function prefixOf(word: string) {
    return word.slice(0, PREFIX_LEN);
}

/**
 * Termo só com as 4 primeiras letras de cada palavra, na mesma ordem
 * ("fio flexivel" -> "fio flex"). null se não muda nada.
 */
export function prefixQuery(queryWords: string[]) {
    const short = queryWords.map(prefixOf).join(' ');
    return short === queryWords.join(' ') ? null : short;
}

/**
 * Quanto uma palavra da busca casa com a descrição:
 * 3 = palavra igual; 2 = abreviação (início de uma no início da outra);
 * 1 = aparece no meio de alguma palavra; 0 = não aparece.
 */
function wordQuality(queryWord: string, descWords: string[]) {
    const prefix = prefixOf(queryWord);
    let best = 0;
    for (const w of descWords) {
        if (w === queryWord) return 3;
        if (
            (w.length >= MIN_ABBR && queryWord.startsWith(w)) ||
            (queryWord.length >= MIN_ABBR && w.startsWith(queryWord)) ||
            // As 4 primeiras letras: "flexiveis" casa com "FLEXIVEL".
            (prefix.length === PREFIX_LEN && w.startsWith(prefix))
        )
            best = Math.max(best, 2);
        else if (w.includes(queryWord)) best = Math.max(best, 1);
    }
    return best;
}

type Scored<T> = {
    item: T;
    index: number;
    /** Por palavra da busca, na ordem digitada: casou (1) ou não (0). */
    matched: number[];
    quality: number;
    startsWithFirst: boolean;
};

/** Quantas palavras da busca casaram com a descrição. */
export function matchedWordCount(description: string, queryWords: string[]) {
    const descWords = splitWords(description);
    return queryWords.filter((q) => wordQuality(q, descWords) > 0).length;
}

export function rankByWords<T extends { descricao?: string }>(
    items: T[],
    query: string,
): T[] {
    const queryWords = splitWords(query);
    if (queryWords.length === 0) return items;

    const scored: Scored<T>[] = items.map((item, index) => {
        const descWords = splitWords(item.descricao ?? '');
        const qualities = queryWords.map((q) => wordQuality(q, descWords));
        return {
            item,
            index,
            matched: qualities.map((q) => (q > 0 ? 1 : 0)),
            quality: qualities.reduce((a, b) => a + b, 0),
            startsWithFirst:
                descWords.length > 0 &&
                wordQuality(queryWords[0], descWords.slice(0, 1)) >= 2,
        };
    });

    scored.sort((a, b) => {
        // 1) Palavras na ordem digitada: casar a 1ª vale mais que a 2ª, que
        //    vale mais que a 3ª...
        for (let i = 0; i < queryWords.length; i++) {
            if (a.matched[i] !== b.matched[i]) return b.matched[i] - a.matched[i];
        }
        // 2) Casamento mais exato (palavra igual > abreviação > pedaço).
        if (a.quality !== b.quality) return b.quality - a.quality;
        // 3) Descrição que começa pela 1ª palavra.
        if (a.startsWithFirst !== b.startsWithFirst)
            return a.startsWithFirst ? -1 : 1;
        // 4) Mantém a ordem da API.
        return a.index - b.index;
    });

    return scored.map((s) => s.item);
}
