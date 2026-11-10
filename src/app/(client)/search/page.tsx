import type { Metadata } from 'next';
import ClientSearch from '@/components/MainPage/ClientSearch';
import { QueryDatabaseCached } from '@/lib/lojabd';
import { redirect } from 'next/navigation';
import styles from './searchpage.module.css';
import { ProductResult, withImages } from './productresult';

// SEO: resultados de busca interna não devem ser indexados (conteúdo
// duplicado/infinito), mas o Google pode seguir os links para os produtos.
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

    // PERFORMANCE: buscas repetidas (mesmo termo) vêm do cache por 60s.
    const findProducts = await QueryDatabaseCached({ key: query });
    const found: any[] = findProducts.success
        ? (findProducts.data?.produtos ?? [])
        : [];

    if (found.length === 0) redirect('/');

    const searchTerm = query.toLowerCase();

    // Cópia: o array veio do cache e não deve ser alterado.
    const sorted = [...found].sort((a, b) => {
        const descA = (a.descricao || '').toLowerCase();
        const descB = (b.descricao || '').toLowerCase();

        const startsA = descA.startsWith(searchTerm);
        const startsB = descB.startsWith(searchTerm);

        // Se 'a' começa e 'b' não, 'a' vem primeiro (-1)
        if (startsA && !startsB) return -1;
        // Se 'b' começa e 'a' não, 'b' vem primeiro (1)
        if (!startsA && startsB) return 1;

        // Se ambos começam ou ambos não começam, mantém a ordem original
        return 0;
    });

    const products = await withImages(sorted);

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
