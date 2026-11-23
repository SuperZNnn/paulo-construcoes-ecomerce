'use client';

import { useEffect, useState } from 'react';
import { FetchRecommendations, ProductSummary } from '@/actions/products';
import styles from '@/components/MainPage/ProductsContainer/ProductsContainer.module.css';
import Carousel from '@/components/MainPage/ProductsContainer/carousel';
import {
    ProductCard,
    ProductSkeleton,
} from '@/components/MainPage/ProductsContainer/clientside';

const STORAGE_KEY = 'product_history';
const COUNT = 10;

/** Lê os vistos recentemente (o mesmo histórico de "Você viu recentemente"). */
function readHistory(): string[] {
    try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
        return Array.isArray(parsed)
            ? parsed.filter((c) => typeof c === 'string').slice(0, COUNT)
            : [];
    } catch {
        return [];
    }
}

/**
 * "Talvez você goste": grupo deste produto + grupos dos vistos recentemente.
 * O algoritmo fica no servidor (lib/recommendations.ts); aqui só busca e
 * mostra no mesmo carrossel dos containers da página inicial.
 */
export default function Recommendations({ codbarra }: { codbarra: string }) {
    const [products, setProducts] = useState<ProductSummary[]>();

    useEffect(() => {
        let cancelled = false;
        setProducts(undefined);

        FetchRecommendations(codbarra, readHistory())
            .then((res) => {
                if (!cancelled) setProducts(res);
            })
            .catch(() => {
                if (!cancelled) setProducts([]);
            });

        return () => {
            cancelled = true;
        };
    }, [codbarra]);

    // Nada para sugerir (ou erro): não mostra o container.
    if (products?.length === 0) return null;

    return (
        <article className={styles.container} style={{ marginTop: 12 }}>
            <header>
                <h4>Talvez você goste</h4>
            </header>

            <section className={styles.gridContainer}>
                <Carousel label='Talvez você goste'>
                    {products
                        ? products.map((product) => (
                              <ProductCard key={product.code} product={product} />
                          ))
                        : Array.from({ length: 5 }, (_, i) => (
                              <ProductSkeleton key={i} />
                          ))}
                </Carousel>
            </section>
        </article>
    );
}
