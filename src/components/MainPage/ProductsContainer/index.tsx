import { prisma } from '@/lib/prisma';
import styles from './ProductsContainer.module.css';
import Image from 'next/image';
import { Products } from '@/generated/prisma/client';
import { Prices } from '@/types/product';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import { Suspense } from 'react';
import Link from 'next/link';

type Categorie = 'bestseller' | 'ferramentas';

const CategorieMap = {
    bestseller: { title: 'OS MAIS VENDIDOS', to: '/bestseller' },
    ferramentas: { title: 'Ferramentas', to: '/ferramentas' },
};

export default async function ProductsContainer({
    categorie,
}: {
    categorie: Categorie;
}) {
    return (
        <Suspense fallback={<LoadingComponent categorie={categorie}/>}>
            <FullComponent categorie={categorie}/>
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

            <section style={{ marginTop: '1vh' }} className={styles.gridContainer}>
                {Array.from({ length: 6 }, (_, index) => (
                    <Product key={index} suspense/>
                ))}
            </section>
        </article>
    )
}

const FullComponent = async ({ categorie }: { categorie: Categorie }) => {
    await new Promise((resolve) => { setTimeout(() => { resolve(true) },5000) })

    const products = await prisma.products.findMany({
        
    });

    return (
        <article
            className={`${styles.container} ${categorie === 'bestseller' ? styles.bestseller : ''}`}
        >
            <header>
                <h4>{CategorieMap[categorie].title}</h4>
                <a href={CategorieMap[categorie].to}>Ver mais</a>
            </header>

            <section style={{ marginTop: '1vh' }} className={styles.gridContainer}>
                {products.map((item) => (
                    <Product data={item} key={item.id}/>
                ))}
            </section>
        </article>
    )
}

const Product = ({ data, suspense }: { data?: Products; suspense?: boolean }) => {
    return (
        <>
            {!suspense && data && <Link href={`/produto/${data.slug}`}>
                <article className={`${styles.product} flex_container between column clear`}>
                    <Image
                        src={data!.image}
                        width={128}
                        height={128}
                        alt={`Produto ${data.productName}`}
                    />

                    <h3>{data.productName}</h3>

                    <p>{formatCurrencyWithLeadingZero((data.prices as Prices).price)}</p>

                    <p style={{ opacity: '.8', fontSize: '.8rem' }}>cod: {data.code}</p>
                    
                </article>
            </Link>}

            {suspense && <article className={`${styles.product} flex_container between column clear`}>
                <div className={`${styles.suspense} flex_container`}>
                    <div className={styles.loader}/>
                </div>
            </article>}
        </>
    );
};
