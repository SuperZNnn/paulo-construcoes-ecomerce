'use client';

import {
    CartData,
    getCartJwt,
    getProductInfo,
    updateCart,
} from '@/actions/commerce';
import { Products } from '@/generated/prisma/client';
import { useEffect, useRef, useState } from 'react';
import styles from './cart.module.css';
import Image from 'next/image';
import mStyles from '@/components/MainPage/ProductsContainer/ProductsContainer.module.css';
import { Prices } from '@/types/product';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import Link from 'next/link';
import { useRouter } from 'nextjs-toploader/app';
import { useToasts } from '@/hooks/useToasts/useToasts';

export function CartList({ data }: { data: CartData[] }) {
    const [dataState, setDataState] = useState<CartData[]>(data);
    const [products, setProducts] = useState<Record<string, Products>>({});

    const isUserAction = useRef(false);
    const router = useRouter();

    useEffect(() => {
        setDataState(data);
    }, [data]);

    useEffect(() => {
        const fetchProducts = async () => {
            const missingProducts = dataState.filter(
                (item) => !products[item.productId],
            );

            if (missingProducts.length === 0) return;

            const results = await Promise.all(
                missingProducts.map(async (item) => {
                    const response = await getProductInfo(item.productId);

                    if (
                        !response.success ||
                        response.status === 404 ||
                        !response.data
                    ) {
                        return { notFoundId: item.productId };
                    }

                    return {
                        id: item.productId,
                        product: response.data,
                    };
                }),
            );

            const notFoundIds = results
                .filter(
                    (res): res is { notFoundId: string } =>
                        res !== null && 'notFoundId' in res,
                )
                .map((res) => res.notFoundId);

            if (notFoundIds.length > 0) {
                setDataState((prev) => {
                    const updatedCart = prev.filter(
                        (item) => !notFoundIds.includes(item.productId),
                    );

                    updateCart(updatedCart).then(() => {
                        router.refresh();
                    });

                    return updatedCart;
                });
                return;
            }

            const validItems = results.filter(
                (item): item is { id: string; product: Products } =>
                    item !== null && 'id' in item,
            );

            const newProducts = validItems.reduce<Record<string, Products>>(
                (acc, item) => {
                    acc[item.id] = item.product;
                    return acc;
                },
                {},
            );

            if (Object.keys(newProducts).length > 0) {
                setProducts((prev) => ({
                    ...prev,
                    ...newProducts,
                }));
            }
        };

        fetchProducts();
    }, [dataState]);

    useEffect(() => {
        if (!isUserAction.current) return;

        const timer = setTimeout(async () => {
            await updateCart(dataState);
            isUserAction.current = false;
            router.refresh();
        }, 500);

        return () => clearTimeout(timer);
    }, [dataState, router]);

    const handleStateChange = (updater: (prev: CartData[]) => CartData[]) => {
        isUserAction.current = true;
        setDataState(updater);
    };

    const total = dataState.reduce((acc, item) => {
        const product = products[item.productId];

        if (!product) return acc;

        const price = (product.prices as Prices).price;

        return acc + price * item.quantity;
    }, 0);

    return (
        <>
            {dataState.map((item) => (
                <Product
                    data={item}
                    product={products[item.productId]}
                    key={item.id}
                    setCartState={handleStateChange}
                />
            ))}

            <p className={styles.total_price}>
                Valor total: <b>{formatCurrencyWithLeadingZero(total)}</b>
            </p>
        </>
    );
}

const Product = ({
    data,
    product,
    setCartState,
}: {
    data: CartData;
    product?: Products;
    setCartState: (updater: (prev: CartData[]) => CartData[]) => void;
}) => {
    const details = product?.details as
        { marca: string | null; description: string | null } | undefined;

    const maxStock = product?.estoque ?? Infinity;
    const isMaxReached = data.quantity >= maxStock;
    const isMinReached = data.quantity <= 1;

    const price = product ? (product.prices as Prices).price : 0;
    const totalPrice = price * data.quantity;

    return (
        <div className={`${styles.cart_product} flex_container between`}>
            <Link
                className={`${styles.product_info} flex_container clear`}
                href={product ? `/produto/${product.id}` : '#'}
            >
                <div className={`${styles.image_container} flex_container`}>
                    {product ? (
                        <Image
                            src={product.image ?? '/images/default_product.png'}
                            width={128}
                            height={128}
                            alt={`Foto do produto ${product.productName}`}
                            style={{ objectFit: 'cover' }}
                        />
                    ) : (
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
                                - Marca: {details?.marca ?? 'Não informado'}
                                <br />
                                Em estoque: {product.estoque}
                                <br />
                                Código: {product.code}
                                <br />
                            </p>
                        )}
                    </div>

                    {product && (
                        <>
                            <p className={styles.price}>
                                Preço Unitário:{' '}
                                <b>{formatCurrencyWithLeadingZero(price)}</b>
                            </p>

                            <p className={styles.price}>
                                Preço Total:{' '}
                                <b>
                                    {formatCurrencyWithLeadingZero(totalPrice)}
                                </b>
                            </p>
                        </>
                    )}
                </div>
            </Link>

            <div className={`${styles.cart_control} flex_container`}>
                <div
                    className={`${styles.general} flex_container column clear`}
                >
                    <button
                        style={{ marginRight: '1vh' }}
                        className='simple_button'
                        onClick={() => {
                            setCartState((prev) =>
                                prev.filter((item) => item.id !== data.id),
                            );
                        }}
                    >
                        <Image
                            style={{ filter: 'invert(100%)' }}
                            src='/images/icons/trash.png'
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
                            setCartState((prev) =>
                                prev.map((item) => {
                                    if (item.id !== data.id) {
                                        return item;
                                    }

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
                            setCartState((prev) =>
                                prev.map((item) => {
                                    if (item.id !== data.id) {
                                        return item;
                                    }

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

export function FinishButton() {
    const router = useRouter();
    const { addToast } = useToasts();

    return (
        <a
            href='/finalizarpagamento'
            onClick={async (e) => {
                e.preventDefault();

                const cartjwt = await getCartJwt();
                if (!cartjwt.success) {
                    if (cartjwt.status === 400) {
                        addToast({ text: 'Carrinho vazio!', type: 'err' });
                    }

                    router.refresh();
                    return;
                }

                router.push(`/finalizarpagamento?cart=${cartjwt.data?.token}`);
            }}
        >
            <button className='simple_button'>Finalizar pagamento</button>
        </a>
    );
}
