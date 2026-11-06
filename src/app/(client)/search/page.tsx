import type { Metadata } from 'next';
import ClientSearch from '@/components/MainPage/ClientSearch';
import { getProductImageKey, QueryDatabase } from '@/lib/lojabd';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import styles from './searchpage.module.css';
import Link from 'next/link';
import { Suspense } from 'react';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';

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

    const findProducts = await QueryDatabase({ key: query });
    const products = findProducts.data.produtos as any[];

    if (products.length === 0) redirect('/');

    const searchTerm = query.toLowerCase();

    products.sort((a, b) => {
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

const ProductResult = ({ data }: { data: any }) => {
    return (
        <Link
            href={`/produto/${data.codbarra}`}
            className={`${styles.product} flex_container clear`}
        >
            <Suspense
                fallback={
                    <Image
                        alt={`Carregando...`}
                        width={64}
                        height={64}
                        src={'/images/default_product.png'}
                    />
                }
            >
                <ProductImageWrapper
                    codbarra={data.codbarra}
                    descricao={data.descricao}
                    grupo={data.grupo ?? null}
                />
            </Suspense>

            <div className={`${styles.info}`}>
                <p className={styles.tt}>{data.descricao.replace(/\*$/, '')}</p>
                <p>Código: {data.codbarra}</p>

                <p style={{ fontSize: '1rem', fontWeight: 'bolder' }}>
                    {formatCurrencyWithLeadingZero(data.valorminimo)}
                </p>
            </div>
        </Link>
    );
};

async function ProductImageWrapper({
    codbarra,
    descricao,
    grupo,
}: {
    codbarra: string;
    descricao: string;
    grupo: string | null;
}) {
    const image = await getProductImageKey(codbarra, descricao, grupo);

    return (
        <Image
            alt={`Produto ${descricao}`}
            width={64}
            height={64}
            src={image}
            style={{ objectFit: 'cover' }}
        />
    );
}
