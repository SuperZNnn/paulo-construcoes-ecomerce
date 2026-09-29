'use client';

import { CartData, getProductInfo, updateCart } from '@/actions/commerce';
import { Products } from '@/generated/prisma/client';
import { Dispatch, SetStateAction, useEffect, useRef, useState } from 'react';
import styles from './cart.module.css';
import Image from 'next/image';
import mStyles from '@/components/MainPage/ProductsContainer/ProductsContainer.module.css';
import { Prices } from '@/types/product';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export function CartList({ data }: { data: CartData[] }) {
    const [dataState, setDataState] = useState<CartData[]>(data);
    const isFirstRender = useRef(true);
    const router = useRouter();

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }

        const timer = setTimeout(async () => {
            await updateCart(dataState);
            router.refresh();
        }, 500);

        return () => clearTimeout(timer);
    }, [dataState]);

    return (
        <>
            {dataState.map((item) => (
                <Product data={item} key={item.id} setState={setDataState} />
            ))}
        </>
    );
}

const Product = ({
    data,
    setState,
}: {
    data: CartData;
    setState: Dispatch<SetStateAction<CartData[]>>;
}) => {
    const [product, setProduct] = useState<Products>();

    useEffect(() => {
        const fetchProduct = async () => {
            const response = await getProductInfo(data.productId);

            if (response.success) {
                setProduct(response.data);
            }
        };

        fetchProduct();
    }, []);

    const details = product?.details as { marca: string | null };

    const maxStock = product?.estoque ?? Infinity;
    const isMaxReached = data.quantity >= maxStock;
    const isMinReached = data.quantity <= 1;

    return (
        <div className={`${styles.cart_product} flex_container between`}>
            <Link
                className={`${styles.product_info} flex_container clear`}
                href={product ? `/produto/${product.slug}` : ''}
            >
                <div className={`${styles.image_container} flex_container`}>
                    {product && (
                        <Image
                            src={product.image}
                            width={128}
                            height={128}
                            alt={`Foto do produto ${product.productName}`}
                            style={{ objectFit: 'cover' }}
                        />
                    )}

                    {!product && (
                        <div
                            className={`${mStyles.suspense} flex_container`}
                            style={{ width: '128px' }}
                        >
                            <div className={mStyles.loader} />
                        </div>
                    )}
                </div>

                <div
                    className={`${styles.display_info} flex_container column between clear`}
                >
                    <div>
                        <h4>{product ? product.productName : 'Carregando'}</h4>

                        {product && (
                            <p className={styles.details}>
                                - Marca: {details.marca}
                                <br />
                                Em estoque: {product.estoque}
                                <br />
                                Código: {product.code}
                                <br />
                            </p>
                        )}
                    </div>

                    {product && (
                        <p className={styles.price}>
                            Preço Unitário:{' '}
                            <b>
                                {formatCurrencyWithLeadingZero(
                                    (product.prices as Prices).price,
                                )}
                            </b>
                        </p>
                    )}
                </div>
            </Link>

            <div className={`${styles.cart_control} flex_container`}>
                <div className={styles.general}>
                    <button
                        style={{ marginRight: '1vh' }}
                        className='simple_button'
                        onClick={() => {
                            setState((prev) =>
                                prev.filter((item) => item.id !== data.id),
                            );
                        }}
                    >
                        <Image
                            style={{ filter: 'invert(100%)' }}
                            src={'/images/icons/trash.png'}
                            width={24}
                            height={24}
                            alt='Remover item do carrinho'
                            title='Remover item do carrinho'
                        />
                    </button>
                </div>

                <div
                    className={`${styles.quantity_controller} flex_container column`}
                >
                    <button
                        className='simple_button flex_container'
                        disabled={isMaxReached || !product}
                        onClick={() => {
                            setState((prev) =>
                                prev.map((item) => {
                                    if (item.id !== data.id) return item;

                                    const nextQuantity = item.quantity + 1;
                                    return {
                                        ...item,
                                        quantity:
                                            nextQuantity > maxStock
                                                ? maxStock
                                                : nextQuantity,
                                    };
                                }),
                            );
                        }}
                    >
                        /\
                    </button>

                    <p>{data.quantity}</p>

                    <button
                        className='simple_button flex_container'
                        disabled={isMinReached}
                        onClick={() => {
                            setState((prev) =>
                                prev.map((item) => {
                                    if (item.id !== data.id) return item;

                                    const nextQuantity = item.quantity - 1;
                                    return {
                                        ...item,
                                        quantity:
                                            nextQuantity < 1 ? 1 : nextQuantity,
                                    };
                                }),
                            );
                        }}
                    >
                        \/
                    </button>
                </div>
            </div>
        </div>
    );
};
