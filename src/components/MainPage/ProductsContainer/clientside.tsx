'use client';

import { useEffect, useState } from 'react';
import styles from './ProductsContainer.module.css';
import { Products } from '@/generated/prisma/client';
// SEGURANÇA: usa as actions públicas validadas em vez do lib/lojabd direto.
import { FetchProductByBarcode, FetchProductImage } from '@/actions/products';
import Link from 'next/link';
import Image from 'next/image';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import { Prices } from '@/types/product';

export function HistoryContainer() {
    const [products, setProducts] = useState<string[]>();

    useEffect(() => {
        const storage = localStorage.getItem('product_history');
        if (!storage) return;

        try {
            const products = JSON.parse(storage);
            if (!Array.isArray(products) || products.length === 0) return;
            setProducts(products.slice(0, 10));
        } catch {
            // localStorage corrompido: ignora o histórico.
        }
    }, []);

    return (
        <>
            {products && (
                <article className={`${styles.container}`}>
                    <header>
                        <h4>{'Visitados Recentemente'.toUpperCase()}</h4>
                    </header>

                    <section
                        style={{ marginTop: '1vh' }}
                        className={styles.gridContainer}
                    >
                        <div className={styles.scroller}>
                            {products.map((item) => (
                                <ProductQuery key={item} productId={item} />
                            ))}
                        </div>
                    </section>
                </article>
            )}
        </>
    );
}

const ProductQuery = ({ productId }: { productId: string }) => {
    const [product, setProduct] = useState<Products | '404'>();

    useEffect(() => {
        const fetchProduct = async () => {
            const response = await FetchProductByBarcode(productId);

            if (response.produtos.length === 0) {
                setProduct('404');
                return;
            }
            const resData = response.produtos[0];

            const map: Products = {
                id: resData.codItem,
                productName: resData.descricao,
                slug: '',
                estoque: 1,
                prices: { price: resData.valorminimo },
                image: await FetchProductImage(
                    resData.codbarra,
                    resData.descricao,
                    resData.grupo,
                ),
                code: resData.codbarra,
                details: {},
                type: 'ferramentas',
                needsRestock: false,
                sells: 2,
            };

            setProduct(map);
        };

        fetchProduct();
    }, []);

    if (product === '404') return null;

    return (
        <>
            {product && (
                <Link
                    href={`/produto/${product.code}`}
                    style={{ display: 'block', flexShrink: 0 }}
                >
                    <article
                        className={`${styles.product} flex_container between column clear`}
                    >
                        <Image
                            src={product.image ?? '/images/default_product.png'}
                            width={128}
                            height={128}
                            alt={`Produto ${product.productName}`}
                        />

                        <h3>{product.productName}</h3>

                        <p>
                            {formatCurrencyWithLeadingZero(
                                (product.prices as Prices).price,
                            )}
                        </p>

                        <p className={styles.code}>
                            cod: {product.code}
                        </p>
                    </article>
                </Link>
            )}
            {!product && (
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
