import type { Metadata } from 'next';
import { QueryDatabaseCached } from '@/lib/lojabd';
import { redirect } from 'next/navigation';
import styles from './searchpage.module.css';
import { ProductResult, withImages } from './productresult';
import {
    matchedWordCount,
    prefixOf,
    prefixQuery,
    rankByWords,
    splitWords,
} from './rank';

export async function generateMetadata({
    searchParams,
}: {
    searchParams: Promise<{ query?: string }>;
}): Promise<Metadata> {
    const { query } = await searchParams;
    return {
        title: query ? `Busca: ${query}` : 'Busca',
        robots: { index: false, follow: true },
    };
}

export default async function SearchPage({
    searchParams,
}: {
    searchParams: Promise<{ query?: string }>;
}) {
    const { query } = await searchParams;
    if (!query) redirect('/');

    const queryWords = splitWords(query);

    // Também busca com as 4 primeiras letras de cada palavra, na ordem
    // digitada ("fio flexivel" -> "fio flex").
    const shortQuery = prefixQuery(queryWords);

    const [full, short, firstWord] = await Promise.all([
        QueryDatabaseCached({ key: query }),
        shortQuery ? QueryDatabaseCached({ key: shortQuery }) : null,
        queryWords.length > 1 && queryWords[0].length >= 2
            ? QueryDatabaseCached({ key: prefixOf(queryWords[0]) })
            : null,
    ]);

    const produtos = (r: typeof full | null): any[] =>
        r?.success ? (r.data?.produtos ?? []) : [];

    // Das buscas extras só entra o que casa com pelo menos 2 palavras
    // digitadas (senão viria todo "fio..." da loja).
    const relevant = (p: any) =>
        matchedWordCount(p.descricao ?? '', queryWords) >=
        Math.min(2, queryWords.length);

    // Junta sem repetir (cópia: os arrays vieram do cache).
    const seen = new Set<string>();
    const found = [
        ...produtos(full),
        ...produtos(short).filter(relevant),
        ...produtos(firstWord).filter(relevant),
    ].filter((p) => {
        const id = String(p.coditem ?? p.codbarra ?? p.descricao);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    });

    if (found.length === 0) redirect('/');

    // Prioridade pelas palavras na ordem digitada.
    const products = await withImages(rankByWords(found, query));

    return (
        <section className={styles.page}>
            <header className={styles.page_header}>
                <h1>Resultados para &ldquo;{query}&rdquo;</h1>
                <p>
                    {products.length}{' '}
                    {products.length === 1
                        ? 'produto encontrado'
                        : 'produtos encontrados'}
                </p>
            </header>

            <div className={styles.list_container}>
                {products.map((item) => (
                    <ProductResult key={item.coditem} data={item} />
                ))}
            </div>
        </section>
    );
}
