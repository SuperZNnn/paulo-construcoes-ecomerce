'use client';

import {
    CartData,
    getCartJwt,
    getProductsInfo,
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
import {
    allowsFraction,
    formatQuantity,
    lineTotalCents,
    MIN_FRACTION_QTY,
    priceSuffix,
    roundQty,
    Unidade,
    unitFromDetails,
    unitShort,
} from '@/utils/units';

export function CartList({ data }: { data: CartData[] }) {
    const [dataState, setDataState] = useState<CartData[]>(data);
    const [products, setProducts] = useState<Record<string, Products>>({});

    const isUserAction = useRef(false);
    const router = useRouter();

    useEffect(() => {
        const fetchProducts = async () => {
            const missingProducts = dataState.filter(
                (item) => !products[item.productId],
            );

            if (missingProducts.length === 0) return;

            // PERFORMANCE: uma chamada para todos os itens (antes, uma por item).
            const info = await getProductsInfo(
                missingProducts.map((item) => item.productId),
            );

            const results = missingProducts.map((item) => {
                const product = info[item.productId];
                if (!product) return { notFoundId: item.productId };
                return { id: item.productId, product };
            });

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

        return acc + lineTotalCents(price, item.quantity) / 100;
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

    const unit = unitFromDetails(product?.details);
    // Kg/metro aceitam quebrado (até 3 casas); unidade só inteiro.
    const fraction = allowsFraction(unit);
    const minQty = fraction ? MIN_FRACTION_QTY : 1;
    const maxStock = product
        ? fraction
            ? Math.floor(product.estoque * 1000 + 1e-9) / 1000
            : Math.floor(product.estoque)
        : Infinity;
    const isMaxReached = data.quantity >= maxStock;
    // As setas somam/subtraem 1 (1 un, 1 kg, 1 m).
    const isMinReached = roundQty(data.quantity - 1) < minQty;

    const setQuantity = (next: number) =>
        setCartState((prev) =>
            prev.map((item) =>
                item.id === data.id
                    ? {
                          ...item,
                          quantity: Math.min(
                              Math.max(roundQty(next), minQty),
                              maxStock,
                          ),
                      }
                    : item,
            ),
        );

    const price = product ? (product.prices as Prices).price : 0;
    const totalPrice = lineTotalCents(price, data.quantity) / 100;

    return (
        <div className={`${styles.cart_product} flex_container between`}>
            <Link
                className={`${styles.product_info} flex_container clear`}
                href={product ? `/produto/${product.id}` : '#'}
            >
                <div className={`${styles.image_container} flex_container`}>
                    {product ? (
                        <img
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
                                Em estoque:{' '}
                                {formatQuantity(product.estoque, unit)}
                                <br />
                                Código: {product.code}
                                <br />
                            </p>
                        )}
                    </div>

                    {product && (
                        <>
                            <p className={styles.price}>
                                {unit === 'KG'
                                    ? 'Preço por kg'
                                    : unit === 'MT'
                                      ? 'Preço por metro'
                                      : 'Preço Unitário'}
                                :{' '}
                                <b>
                                    {formatCurrencyWithLeadingZero(price)}
                                    {priceSuffix(unit)}
                                </b>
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
                        type='button'
                        className={`simple_button flex_container ${styles.remove}`}
                        onClick={() => {
                            setCartState((prev) =>
                                prev.filter((item) => item.id !== data.id),
                            );
                        }}
                    >
                        <img
                            style={{ filter: 'invert(100%)' }}
                            src='/images/icons/trash.png'
                            width={18}
                            height={18}
                            alt=''
                        />
                        Remover
                    </button>
                </div>

                <div
                    className={`${styles.quantity_controller} flex_container column`}
                >
                    <button
                        className='simple_button flex_container'
                        disabled={isMaxReached || !product}
                        onClick={() => setQuantity(data.quantity + 1)}
                    >
                        /\
                    </button>

                    {fraction ? (
                        <FractionInput
                            key={data.quantity}
                            value={data.quantity}
                            unit={unit}
                            onCommit={setQuantity}
                        />
                    ) : (
                        <p>{data.quantity}</p>
                    )}

                    <button
                        className='simple_button flex_container'
                        disabled={isMinReached}
                        onClick={() => setQuantity(data.quantity - 1)}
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
            className={`simple_button primary_button ${styles.finish_link}`}
        >
            Continuar para entrega
        </a>
    );
}

/** Campo de quantidade em kg/metro: aceita quebrado (0,1 / 2,4). */
const FractionInput = ({
    value,
    unit,
    onCommit,
}: {
    value: number;
    unit: Unidade;
    onCommit: (next: number) => void;
}) => {
    const [text, setText] = useState(String(value));

    const commit = () => {
        const num = parseFloat(text.replace(',', '.'));
        if (Number.isFinite(num) && num > 0) onCommit(num);
        else setText(String(value));
    };

    return (
        <span className='flex_container' style={{ gap: '.2rem' }}>
            <input
                type='number'
                inputMode='decimal'
                step='any'
                min={MIN_FRACTION_QTY}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                }}
                aria-label={unit === 'KG' ? 'Quantidade em quilos' : 'Quantidade em metros'}
                style={{ width: '4.5rem', textAlign: 'center' }}
            />
            <span>{unitShort(unit)}</span>
        </span>
    );
};
