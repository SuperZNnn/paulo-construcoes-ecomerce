import { prisma } from '@/lib/prisma';
import styles from './ProductsContainer.module.css';
import Image from 'next/image';
import { Prisma, Products } from '@/generated/prisma/client';
import { Prices } from '@/types/product';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import { Suspense } from 'react';
import Link from 'next/link';

type Categorie = 'bestseller' | 'ferramentas' | 'encanamento';

export const CategorieMap = {
    bestseller: { title: 'OS MAIS VENDIDOS', to: '/bestsellers' },
    ferramentas: { title: 'Ferramentas', to: '/categoria/ferramentas' },
    encanamento: { title: 'Encanamento', to: '/categoria/encanamento' },
};

export default async function ProductsContainer({
    categorie,
}: {
    categorie: Categorie;
}) {
    return (
        <Suspense fallback={<LoadingComponent categorie={categorie} />}>
            <FullComponent categorie={categorie} />
        </Suspense>
    );
}

const LoadingComponent = ({ categorie }: { categorie: Categorie }) => {
    return (
        <article
            className={`${styles.container} ${categorie === 'bestseller' ? styles.bestseller : ''}`}
        >
            <header>
                <h4>{CategorieMap[categorie].title}</h4>
                <a href={CategorieMap[categorie].to}>Ver mais</a>
            </header>

            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <div className={styles.scroller}>
                    {Array.from({ length: 6 }, (_, index) => (
                        <Product key={index} suspense />
                    ))}
                </div>
            </section>
        </article>
    );
};

const FullComponent = async ({ categorie }: { categorie: Categorie }) => {
    const where: Prisma.ProductsWhereInput =
        categorie !== 'bestseller' ? { type: categorie } : {};

    const products = await prisma.products.findMany({
        take: 6,
        where,
    });

    return (
        <article
            className={`${styles.container} ${categorie === 'bestseller' ? styles.bestseller : ''}`}
        >
            <header>
                <h4>{CategorieMap[categorie].title}</h4>
                <a href={CategorieMap[categorie].to}>Ver mais</a>
            </header>

            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <div className={styles.scroller}>
                    {products.map((item) => (
                        <Product data={item} key={item.id} />
                    ))}
                </div>
            </section>
        </article>
    );
};

export const Product = ({
    data,
    suspense,
}: {
    data?: Products;
    suspense?: boolean;
}) => {
    return (
        <>
            {!suspense && data && (
                <Link
                    href={`/produto/${data.slug}`}
                    style={{ display: 'block', flexShrink: 0 }}
                >
                    <article
                        className={`${styles.product} flex_container between column clear`}
                    >
                        <Image
                            src={data.image}
                            width={128}
                            height={128}
                            alt={`Produto ${data.productName}`}
                        />

                        <h3>{data.productName}</h3>

                        <p>
                            {formatCurrencyWithLeadingZero(
                                (data.prices as Prices).price,
                            )}
                        </p>

                        <p style={{ opacity: '.8', fontSize: '.8rem' }}>
                            cod: {data.code}
                        </p>
                    </article>
                </Link>
            )}

            {suspense && (
                <article
                    className={`${styles.product} flex_container between column clear`}
                >
                    <div className={`${styles.suspense} flex_container`}>
                        <div className={styles.loader} />
                    </div>
                </article>
            )}
        </>
    );
};
