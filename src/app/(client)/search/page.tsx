import ClientSearch from '@/components/MainPage/ClientSearch';
import { getProductImageKey, QueryDatabase } from '@/lib/lojabd';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import styles from './searchpage.module.css';
import Link from 'next/link';
import { Suspense } from 'react';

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
        <Link href={`/produto/${data.codbarra}`} className={`${styles.product} flex_container clear`}>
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
                <ProductImageWrapper descricao={data.descricao} />
            </Suspense>

            <div className={`${styles.info}`}>
                <p className={styles.tt}>{data.descricao.replace(/\*$/, '')}</p>
                <p>Código: {data.codbarra}</p>
            </div>
        </Link>
    );
};

async function ProductImageWrapper({ descricao }: { descricao: string }) {
    const image = await getProductImageKey(descricao);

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
