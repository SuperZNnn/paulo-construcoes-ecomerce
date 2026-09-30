'use client';

import { useState, useEffect } from 'react';
import styles from './finishpayment.module.css';
import { CartData, getProductInfo } from '@/actions/commerce';
import { Products } from '@/generated/prisma/client';
import { Prices } from '@/types/product';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import Image from 'next/image';

type ProductWithDetails = {
    cartItem: CartData;
    info?: Products;
    selected: boolean;
};

type AddressData = {
    street: string;
    number: string;
    referencePoint: string;
};

export default function FinishPaymentClientSide({
    products,
}: {
    products: CartData[];
}) {
    const [deliveryType, setDeliveryType] = useState<'home' | 'shop'>('home');
    const [items, setItems] = useState<ProductWithDetails[]>(() =>
        products.map((item) => ({
            cartItem: item,
            selected: true,
        })),
    );

    const [address, setAddress] = useState<AddressData>({
        street: '',
        number: '',
        referencePoint: '',
    });

    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        const fetchMissingProducts = async () => {
            const updatedItems = await Promise.all(
                items.map(async (item) => {
                    if (item.info) return item;

                    const response = await getProductInfo(
                        item.cartItem.productId,
                    );
                    if (response.success && response.data) {
                        return { ...item, info: response.data };
                    }
                    return item;
                }),
            );

            setItems(updatedItems);
        };

        fetchMissingProducts();
    }, []);

    const toggleSelect = (id: string) => {
        setItems((prev) =>
            prev.map((item) =>
                item.cartItem.id === id
                    ? { ...item, selected: !item.selected }
                    : item,
            ),
        );
    };

    const subtotal = items.reduce((acc, item) => {
        if (!item.selected || !item.info) return acc;
        const price = (item.info.prices as Prices).price;
        return acc + price * item.cartItem.quantity;
    }, 0);

    const shippingFee = deliveryType === 'home' ? 5 : 0;
    const grandTotal = subtotal + shippingFee;

    const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setAddress((prev) => ({
            ...prev,
            [name]: name === 'number' ? value.replace(/\D/g, '') : value,
        }));
        if (errorMessage) setErrorMessage(null);
    };

    const handlePayment = () => {
        setErrorMessage(null);

        const selectedItems = items.filter((i) => i.selected);

        if (selectedItems.length === 0) {
            setErrorMessage(
                'Selecione pelo menos um item para prosseguir com o pagamento.',
            );
            return;
        }

        if (deliveryType === 'home') {
            if (
                !address.street.trim() ||
                !address.number.trim() ||
                !address.referencePoint.trim()
            ) {
                setErrorMessage(
                    'Por favor, preencha todos os campos do endereço de entrega.',
                );
                return;
            }
        }

        const checkoutPayload = {
            deliveryType,
            address: deliveryType === 'home' ? address : null,
            items: selectedItems.map((item) => ({
                cartItemId: item.cartItem.id,
                productId: item.cartItem.productId,
                quantity: item.cartItem.quantity,
                unitPrice: item.info ? (item.info.prices as Prices).price : 0,
                productName: item.info?.productName ?? '',
            })),
            summary: {
                subtotal,
                shippingFee,
                grandTotal,
            },
        };

        console.log('Dados para pagamento:', checkoutPayload);
    };

    return (
        <section className={`${styles.general} flex_container between clear`}>
            <div
                className={`${styles.change_options} flex_container column clear`}
            >
                <RetTypeOption
                    deliveryType={deliveryType}
                    setDeliveryType={setDeliveryType}
                />

                <div className={`${styles.product_list} flex_container column`}>
                    {items.map((item) => (
                        <CheckoutProductCard
                            key={item.cartItem.id}
                            item={item}
                            onToggle={() => toggleSelect(item.cartItem.id)}
                        />
                    ))}
                </div>
            </div>

            <div className={styles.prices_list}>
                {deliveryType === 'home' && (
                    <div
                        className='flex_container column'
                        style={{ marginBottom: '1.5rem', gap: '0.5rem' }}
                    >
                        <h4>Endereço de Entrega</h4>
                        <div
                            className='flex_container'
                            style={{ gap: '1vh', width: '100%' }}
                        >
                            <input
                                style={{ width: '75%' }}
                                type='text'
                                name='street'
                                placeholder='Nome da Rua'
                                value={address.street}
                                onChange={handleAddressChange}
                                className={styles.input_field}
                            />
                            <input
                                style={{ width: '25%' }}
                                type='text'
                                name='number'
                                placeholder='Número'
                                value={address.number}
                                onChange={handleAddressChange}
                                className={styles.input_field}
                                inputMode='numeric'
                            />
                        </div>
                        <input
                            style={{ width: '100%' }}
                            type='text'
                            name='referencePoint'
                            placeholder='Ponto de Referência'
                            value={address.referencePoint}
                            onChange={handleAddressChange}
                            className={styles.input_field}
                        />
                    </div>
                )}

                <h3>Resumo do Pedido</h3>
                <div className='flex_container between'>
                    <span>Subtotal:</span>
                    <span>{formatCurrencyWithLeadingZero(subtotal)}</span>
                </div>
                <div className='flex_container between'>
                    <span>
                        Entrega (
                        {deliveryType === 'home' ? 'Em Casa' : 'Retirada'}):
                    </span>
                    <span>{formatCurrencyWithLeadingZero(shippingFee)}</span>
                </div>
                <hr />
                <div className='flex_container between'>
                    <strong>Total:</strong>
                    <strong>{formatCurrencyWithLeadingZero(grandTotal)}</strong>
                </div>

                {errorMessage && (
                    <p
                        style={{
                            color: 'red',
                            fontSize: '0.875rem',
                            marginTop: '0.5rem',
                            textAlign: 'justify',
                            fontFamily: 'var(--font-inter)',
                        }}
                    >
                        {errorMessage}
                    </p>
                )}

                <button
                    className='simple_button'
                    onClick={handlePayment}
                    style={{ marginTop: '1rem', width: '100%' }}
                >
                    Pagar Agora
                </button>
            </div>
        </section>
    );
}

const CheckoutProductCard = ({
    item,
    onToggle,
}: {
    item: ProductWithDetails;
    onToggle: () => void;
}) => {
    const { cartItem, info, selected } = item;
    const price = info ? (info.prices as Prices).price : 0;
    const totalPrice = price * cartItem.quantity;

    return (
        <div className={`${styles.cart_product} flex_container between`}>
            <div className='flex_container clear'>
                <input
                    type='checkbox'
                    checked={selected}
                    onChange={onToggle}
                    style={{ marginRight: '1rem', cursor: 'pointer' }}
                />

                <div className={`${styles.image_container} flex_container`}>
                    {info ? (
                        <Image
                            src={info.image}
                            width={80}
                            height={80}
                            alt={`Foto do produto ${info.productName}`}
                            style={{ objectFit: 'cover' }}
                        />
                    ) : (
                        <div
                            style={{
                                width: '80px',
                                height: '80px',
                                background: '#ccc',
                            }}
                        />
                    )}
                </div>

                <div
                    className={`${styles.display_info} flex_container column center clear`}
                >
                    <h4>{info ? info.productName : 'Carregando...'}</h4>
                    <p>Qtd: {cartItem.quantity}</p>
                </div>
            </div>

            <div className='flex_container column center'>
                <p className={styles.price}>
                    <b>{formatCurrencyWithLeadingZero(totalPrice)}</b>
                </p>
            </div>
        </div>
    );
};

const RetTypeOption = ({
    deliveryType,
    setDeliveryType,
}: {
    deliveryType: 'home' | 'shop';
    setDeliveryType: (val: 'home' | 'shop') => void;
}) => {
    return (
        <div className={`${styles.ret_options} flex_container column clear`}>
            <h4>Forma de entrega</h4>

            <div className='flex_container'>
                <div
                    className={`${styles.ind} ${
                        deliveryType === 'shop' ? styles.shop : ''
                    }`}
                />

                <button type='button' onClick={() => setDeliveryType('home')}>
                    Receba em Casa
                </button>
                <button type='button' onClick={() => setDeliveryType('shop')}>
                    Retire na Loja
                </button>
            </div>
        </div>
    );
};
