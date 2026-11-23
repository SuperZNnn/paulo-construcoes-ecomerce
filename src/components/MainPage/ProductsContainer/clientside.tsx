'use client';

import { useEffect, useState } from 'react';
import styles from './ProductsContainer.module.css';
// SEGURANÇA: usa as actions públicas validadas em vez do lib/lojabd direto.
import { FetchProductsSummary, ProductSummary } from '@/actions/products';
import Link from 'next/link';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import { normalizeUnit, priceSuffix } from '@/utils/units';

const MAX_HISTORY = 10;

export function HistoryContainer() {
    const [codes, setCodes] = useState<string[]>();
    const [products, setProducts] = useState<ProductSummary[]>();

    useEffect(() => {
        const storage = localStorage.getItem('product_history');
        if (!storage) return;

        let history: string[];
        try {
            const parsed = JSON.parse(storage);
            if (!Array.isArray(parsed) || parsed.length === 0) return;
            history = parsed
                .filter((c) => typeof c === 'string')
                .slice(0, MAX_HISTORY);
        } catch {
            // localStorage corrompido: ignora o histórico.
            return;
        }
        if (history.length === 0) return;

        setCodes(history);

        // PERFORMANCE: uma única chamada para todos os produtos
        // (antes eram 2 chamadas por produto).
        let cancelled = false;
        FetchProductsSummary(history)
            .then((res) => {
                if (!cancelled) setProducts(res);
            })
            .catch(() => {
                if (!cancelled) setProducts([]);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    if (!codes || products?.length === 0) return null;

    return (
        <article className={`${styles.container}`}>
            <header>
                <h4>{'Visitados Recentemente'.toUpperCase()}</h4>
            </header>

            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <div className={styles.scroller}>
                    {products
                        ? products.map((product) => (
                              <ProductCard key={product.code} product={product} />
                          ))
                        : codes.map((code) => <ProductSkeleton key={code} />)}
                </div>
            </section>
        </article>
    );
}

const ProductCard = ({ product }: { product: ProductSummary }) => (
    <Link
        href={`/produto/${product.code}`}
        style={{ display: 'block', flexShrink: 0 }}
    >
        <article
            className={`${styles.product} flex_container between column clear`}
        >
            <img
                src={product.image ?? '/images/default_product.png'}
                width={128}
                height={128}
                alt={`Produto ${product.name}`}
            />

            <h3>{product.name}</h3>

            <p>
                {formatCurrencyWithLeadingZero(product.price)}
                {priceSuffix(normalizeUnit(product.unidade))}
            </p>

            <p className={styles.code}>cod: {product.code}</p>
        </article>
    </Link>
);

const ProductSkeleton = () => (
    <article
        className={`${styles.product} flex_container between column clear`}
    >
        <div className={`${styles.suspense} flex_container`}>
            <div className={styles.loader} />
        </div>
    </article>
);
