import type { Metadata } from 'next';
import ClientSearch from '@/components/MainPage/ClientSearch';
import { QueryDatabaseCached } from '@/lib/lojabd';
import { redirect } from 'next/navigation';
import styles from './searchpage.module.css';
import { ProductResult, withImages } from './productresult';
import { matchedWordCount, rankByWords, splitWords } from './rank';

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

    const [full, firstWord] = await Promise.all([
        QueryDatabaseCached({ key: query }),
        queryWords.length > 1 && queryWords[0].length >= 2
            ? QueryDatabaseCached({ key: queryWords[0] })
            : null,
    ]);

    const fullFound: any[] = full.success ? (full.data?.produtos ?? []) : [];
    // Da busca pela 1ª palavra, só entra o que casa com pelo menos 2
    // palavras digitadas (senão viria todo "fio..." da loja).
    const extraFound: any[] = (
        firstWord?.success ? (firstWord.data?.produtos ?? []) : []
    ).filter(
        (p: any) =>
            matchedWordCount(p.descricao ?? '', queryWords) >=
            Math.min(2, queryWords.length),
    );

    // Junta sem repetir (cópia: os arrays vieram do cache).
    const seen = new Set<string>();
    const found = [...fullFound, ...extraFound].filter((p) => {
        const id = String(p.coditem ?? p.codbarra ?? p.descricao);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    });

    if (found.length === 0) redirect('/');

    // Prioridade pelas palavras na ordem digitada.
    const products = await withImages(rankByWords(found, query));

    return (
        <section>
            <ClientSearch />

            <div className={`${styles.list_container} flex_container`}>
                {products.map((item) => (
                    <ProductResult key={item.coditem} data={item} />
                ))}
            </div>
        </section>
    );
}
