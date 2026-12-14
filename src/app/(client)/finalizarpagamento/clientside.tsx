'use client';

import { useState, useEffect, useRef } from 'react';
import styles from './finishpayment.module.css';
import { CartData, getProductInfo, updateCart } from '@/actions/commerce';
import { Products } from '@/generated/prisma/client';
import { Prices } from '@/types/product';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import {
    formatQuantity,
    lineTotalCents,
    unitFromDetails,
} from '@/utils/units';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { createOrder } from '@/actions/pagarme';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { useRouter } from 'nextjs-toploader/app';
import Link from 'next/link';

export type ProductWithDetails = {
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
    userData,
}: {
    products: CartData[];
    userData: { email: string; fullname: string; cpf: string } | undefined;
}) {
    const { addToast, setDone } = useToasts();
    const router = useRouter();

    const searchParams = useSearchParams();
    const cartJwt = searchParams.get('cart');

    const [deliveryType, setDeliveryType] = useState<'home' | 'shop'>('shop');
    const [items, setItems] = useState<ProductWithDetails[]>(() =>
        products.map((item) => ({
            cartItem: item,
            selected: true,
        })),
    );

    const [loading, setLoading] = useState<boolean>(false);

    const [address, setAddress] = useState<AddressData>({
        street: '',
        number: '',
        referencePoint: '',
    });
    const [clientData, setClientData] = useState<{
        name: string;
        email: string;
        cpf: string;
        phone: string;
    }>({
        name: userData?.fullname ?? '',
        email: userData?.email ?? '',
        cpf: userData?.cpf ?? '',
        phone: '',
    });

    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        const fetchMissingProducts = async () => {
            const notFoundIds: string[] = [];

            const updatedItems = await Promise.all(
                items.map(async (item) => {
                    if (item.info) return item;

                    const response = await getProductInfo(
                        item.cartItem.productId,
                    );

                    if (response.status === 404) {
                        notFoundIds.push(item.cartItem.id);
                        return null;
                    }

                    return { ...item, info: response.data };
                }),
            );

            if (notFoundIds.length > 0) {
                const filteredItems = updatedItems.filter(
                    (item): item is ProductWithDetails =>
                        item !== null &&
                        !notFoundIds.includes(item.cartItem.id),
                );

                setItems(filteredItems);

                const validCartData = filteredItems.map(
                    (item) => item.cartItem,
                );
                await updateCart(validCartData);
                return;
            }

            const validItems = updatedItems.filter(
                (item): item is ProductWithDetails => item !== null,
            );

            setItems(validItems);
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

    const { subtotalPix, subtotalCard } = items.reduce(
        (acc, item) => {
            if (!item.selected || !item.info) return acc;
            const prices = item.info.prices as Prices;

            return {
                subtotalPix:
                    acc.subtotalPix +
                    lineTotalCents(prices.price, item.cartItem.quantity) / 100,
                subtotalCard:
                    acc.subtotalCard +
                    lineTotalCents(prices.promo ?? 0, item.cartItem.quantity) / 100,
            };
        },
        { subtotalPix: 0, subtotalCard: 0 },
    );

    const shippingFee = deliveryType === 'home' ? 5 : 0;

    const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setAddress((prev) => ({
            ...prev,
            [name]: name === 'number' ? value.replace(/\D/g, '') : value,
        }));
        if (errorMessage) setErrorMessage(null);
    };

    const handlePhoneChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 11) {
            value = value.slice(0, 11);
        }

        if (value.length > 10) {
            value = value.replace(/^(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
        } else if (value.length > 6) {
            value = value.replace(/^(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
        } else if (value.length > 2) {
            value = value.replace(/^(\d{2})(\d{0,5})/, '($1) $2');
        } else if (value.length > 0) {
            value = value.replace(/^(\d*)/, '($1');
        }

        setClientData((prev) => ({ ...prev, phone: value }));
    };
    const handleCpfChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 11) {
            value = value.slice(0, 11);
        }

        if (value.length > 9) {
            value = value.replace(
                /^(\d{3})(\d{3})(\d{3})(\d{0,2})/,
                '$1.$2.$3-$4',
            );
        } else if (value.length > 6) {
            value = value.replace(/^(\d{3})(\d{3})(\d{0,3})/, '$1.$2.$3');
        } else if (value.length > 3) {
            value = value.replace(/^(\d{3})(\d{0,3})/, '$1.$2');
        }

        setClientData((prev) => ({ ...prev, cpf: value }));
    };

    const handlePayment = async () => {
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

        const cleanPhone = clientData.phone.replace(/\D/g, '');

        if (
            cleanPhone.length !== 11 ||
            clientData.cpf.length !== 14 ||
            clientData.email.length === 0 ||
            clientData.name.length === 0
        ) {
            addToast({ text: 'Dados inválidos!', type: 'err' });
            return;
        }

        const phoneArea = cleanPhone.slice(0, 2);
        const phoneNumber = cleanPhone.slice(2);

        const toast = addToast({
            text: 'Carregando credenciais!',
            type: 'loading',
        });
        setLoading(true);

        const response = await createOrder({
            cartjwt: cartJwt!,
            address,
            customer: {
                formatedPhone: clientData.phone,
                phoneArea,
                phoneNumber,
                email: clientData.email,
                name: clientData.name,
                cpf: clientData.cpf,
            },
        });
        setDone(toast!);
        setLoading(false);

        if (response.success) {
            addToast({ text: 'Sucesso!', type: 'success' });
            const params = new URLSearchParams({
                id: String(response.data?.orderid ?? ''),
                token: String(response.data?.token ?? ''),
            });
            router.push(`/order/view?${params.toString()}`);
        } else {
            addToast({
                text:
                    response.status === 423
                        ? response.error!
                        : 'Os produtos não estão disponíveis no momento!',
                type: 'err',
            });
        }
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
                <div
                    className='flex_container column'
                    style={{ marginBottom: '1.5rem', gap: '0.5rem' }}
                >
                    <h4>Dados do Cliente</h4>

                    <div className={styles.field} style={{ width: '100%' }}>
                        <label htmlFor='checkout-name'>Nome completo</label>
                        <input
                            id='checkout-name'
                            type='text'
                            name='fullname'
                            autoComplete='name'
                            placeholder='Ex: Maria da Silva'
                            value={clientData.name}
                            onChange={(e) => {
                                setClientData((prev) => ({
                                    ...prev,
                                    name: e.target.value,
                                }));
                            }}
                            className={styles.input_field}
                        />
                    </div>

                    <div className={styles.field} style={{ width: '100%' }}>
                        <label htmlFor='checkout-email'>E-mail</label>
                        <input
                            id='checkout-email'
                            type='text'
                            name='email'
                            inputMode='email'
                            autoComplete='email'
                            placeholder='Ex: maria@email.com'
                            value={clientData.email}
                            onChange={(e) => {
                                setClientData((prev) => ({
                                    ...prev,
                                    email: e.target.value,
                                }));
                            }}
                            className={styles.input_field}
                        />
                    </div>

                    <div
                        className='flex_container'
                        style={{ gap: '1vh', width: '100%' }}
                    >
                        <div className={styles.field} style={{ width: '50%' }}>
                            <label htmlFor='checkout-phone'>
                                Telefone / WhatsApp
                            </label>
                            <input
                                id='checkout-phone'
                                type='text'
                                name='phone'
                                inputMode='numeric'
                                autoComplete='tel-national'
                                placeholder='(DD) NNNNN-NNNN'
                                value={clientData.phone}
                                onChange={handlePhoneChange}
                                className={styles.input_field}
                            />
                        </div>
                        <div className={styles.field} style={{ width: '50%' }}>
                            <label htmlFor='checkout-cpf'>CPF</label>
                            <input
                                id='checkout-cpf'
                                type='text'
                                name='cpf'
                                inputMode='numeric'
                                placeholder='000.000.000-00'
                                value={clientData.cpf}
                                onChange={handleCpfChange}
                                className={styles.input_field}
                            />
                        </div>
                    </div>

                    {deliveryType === 'home' && (
                        <>
                            <h4 style={{ marginTop: '1vh' }}>
                                Endereço de Entrega
                            </h4>
                            <div
                                className='flex_container'
                                style={{ gap: '1vh', width: '100%' }}
                            >
                                <div
                                    className={styles.field}
                                    style={{ width: '75%' }}
                                >
                                    <label htmlFor='checkout-street'>Rua</label>
                                    <input
                                        id='checkout-street'
                                        type='text'
                                        name='street'
                                        autoComplete='address-line1'
                                        placeholder='Ex: Rua das Flores'
                                        value={address.street}
                                        onChange={handleAddressChange}
                                        className={styles.input_field}
                                    />
                                </div>
                                <div
                                    className={styles.field}
                                    style={{ width: '25%' }}
                                >
                                    <label htmlFor='checkout-number'>
                                        Número
                                    </label>
                                    <input
                                        id='checkout-number'
                                        type='text'
                                        name='number'
                                        placeholder='Ex: 123'
                                        value={address.number}
                                        onChange={handleAddressChange}
                                        className={styles.input_field}
                                        inputMode='numeric'
                                    />
                                </div>
                            </div>
                            <div
                                className={styles.field}
                                style={{ width: '100%' }}
                            >
                                <label htmlFor='checkout-reference'>
                                    Ponto de referência
                                </label>
                                <input
                                    id='checkout-reference'
                                    type='text'
                                    name='referencePoint'
                                    placeholder='Ex: Ao lado da padaria'
                                    value={address.referencePoint}
                                    onChange={handleAddressChange}
                                    className={styles.input_field}
                                />
                            </div>
                        </>
                    )}
                </div>

                <h3>Resumo do Pedido</h3>
                <div className='flex_container between'>
                    <span>Subtotal:</span>
                    <span>{formatCurrencyWithLeadingZero(subtotalPix)}</span>
                </div>
                {deliveryType === 'home' && (
                    <div className='flex_container between'>
                        <span>Entrega (estimativa):</span>

                        <span>
                            {formatCurrencyWithLeadingZero(shippingFee)}
                        </span>
                    </div>
                )}
                <hr />
                <div className='flex_container between'>
                    <strong>Total:</strong>
                    <strong>
                        {formatCurrencyWithLeadingZero(subtotalPix)}
                    </strong>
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
                    className='simple_button primary_button'
                    onClick={handlePayment}
                    style={{ marginTop: '1rem', width: '100%', minHeight: 52 }}
                    disabled={loading}
                >
                    {loading ? 'Enviando...' : 'Enviar pedido para a loja'}
                </button>

                <p className={styles.next_hint}>
                    Você ainda não paga agora. A loja confere estoque e frete
                    em até 5 minutos e, depois, você paga com Pix ou cartão na
                    página do pedido.
                </p>

                <p
                    style={{
                        fontSize: '0.75rem',
                        marginTop: '0.5rem',
                        textAlign: 'center',
                        fontFamily: 'var(--font-inter)',
                    }}
                >
                    Ao prosseguir com a compra, você concorda com nossos{' '}
                    <Link prefetch={false}
                        href='/termos'
                        target='_blank'
                        style={{ textDecoration: 'underline' }}
                    >
                        Termos de Uso
                    </Link>
                    .
                </p>
            </div>
        </section>
    );
}

export const CheckoutProductCard = ({
    item,
    onToggle,
    adjustment,
}: {
    item: ProductWithDetails;
    onToggle: () => void;
    /** Alteração feita pela loja por falta de estoque (página do pedido). */
    adjustment?: {
        originalQuantity: number;
        removed: boolean;
        changed: boolean;
    };
}) => {
    const { cartItem, info, selected } = item;
    const price = info ? (info.prices as Prices).price : 0;
    const totalPrice = lineTotalCents(price, cartItem.quantity) / 100;
    const unit = unitFromDetails(info?.details);
    const removed = !!adjustment?.removed;
    const changed = !!adjustment?.changed;
    const originalTotal = adjustment
        ? lineTotalCents(price, adjustment.originalQuantity) / 100
        : totalPrice;

    return (
        <div
            className={`${styles.cart_product} flex_container between`}
            style={removed ? { opacity: 0.5 } : undefined}
        >
            <div className='flex_container clear'>
                <input
                    type='checkbox'
                    checked={selected}
                    onChange={onToggle}
                    style={{ marginRight: '1rem', cursor: 'pointer' }}
                />

                <div className={`${styles.image_container} flex_container`}>
                    {info ? (
                        <img
                            src={info.image ?? '/images/default_product.png'}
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
                    {removed ? (
                        <>
                            <p>
                                Qtd:{' '}
                                <s>
                                    {formatQuantity(
                                        adjustment!.originalQuantity,
                                        unit,
                                    )}
                                </s>
                            </p>
                            <p className={styles.adjust_tag}>
                                Removido por falta de estoque
                            </p>
                        </>
                    ) : changed ? (
                        <>
                            <p>
                                Qtd:{' '}
                                <s>
                                    {formatQuantity(
                                        adjustment!.originalQuantity,
                                        unit,
                                    )}
                                </s>{' '}
                                <b>{formatQuantity(cartItem.quantity, unit)}</b>
                            </p>
                            <p className={styles.adjust_tag}>
                                Quantidade alterada por falta de estoque
                            </p>
                        </>
                    ) : (
                        <p>Qtd: {formatQuantity(cartItem.quantity, unit)}</p>
                    )}
                </div>
            </div>

            <div className='flex_container column center'>
                {(removed || changed) && (
                    <p className={styles.price} style={{ opacity: 0.7 }}>
                        <s>{formatCurrencyWithLeadingZero(originalTotal)}</s>
                    </p>
                )}
                {!removed && (
                    <p className={styles.price}>
                        <b>{formatCurrencyWithLeadingZero(totalPrice)}</b>
                    </p>
                )}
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
        <div className={styles.ret_options}>
            <h4>Como você quer receber?</h4>
            <p className={styles.ret_hint}>Escolha uma das opções abaixo</p>

            <div className={styles.ret_choices}>
                <button
                    type='button'
                    aria-pressed={deliveryType === 'shop'}
                    className={deliveryType === 'shop' ? styles.active : ''}
                    onClick={() => setDeliveryType('shop')}
                >
                    <span className={styles.ret_badge}>Sem frete</span>
                    <span className={styles.ret_icon} aria-hidden='true'>
                        <svg viewBox='0 0 24 24' width='28' height='28' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
                            <path d='M3 9l1.5-5h15L21 9' />
                            <path d='M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z' />
                            <path d='M5 13v8h14v-8' />
                            <path d='M10 21v-5h4v5' />
                        </svg>
                    </span>
                    <span className={styles.ret_text}>
                        <strong>Retire na Loja</strong>
                        <span>Praça Prof. José Mendes, 54</span>
                    </span>
                    <span className={styles.ret_radio} aria-hidden='true' />
                </button>
                <button
                    type='button'
                    aria-pressed={deliveryType === 'home'}
                    className={deliveryType === 'home' ? styles.active : ''}
                    onClick={() => setDeliveryType('home')}
                >
                    <span className={styles.ret_icon} aria-hidden='true'>
                        <svg viewBox='0 0 24 24' width='28' height='28' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
                            <path d='M1 3h15v13H1z' />
                            <path d='M16 8h4l3 3v5h-7z' />
                            <circle cx='5.5' cy='18.5' r='2.5' />
                            <circle cx='18.5' cy='18.5' r='2.5' />
                        </svg>
                    </span>
                    <span className={styles.ret_text}>
                        <strong>Receba em Casa</strong>
                        <span>A loja informa o frete antes de você pagar</span>
                    </span>
                    <span className={styles.ret_radio} aria-hidden='true' />
                </button>
            </div>
        </div>
    );
};
