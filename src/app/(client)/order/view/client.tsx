'use client';

import { deleteOrder, getProductInfo, updateCart } from '@/actions/commerce';
import {
    CheckoutProductCard,
    ProductWithDetails,
} from '../../finalizarpagamento/clientside';
import { useEffect, useState } from 'react';
import { useRouter } from 'nextjs-toploader/app';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { usePathname } from 'next/navigation';
import PaymentModal from '../../finalizarpagamento/paymodal';
import { JsonValue } from '@prisma/client/runtime/client';

export function CardProductList({
    products,
    disableEdit,
    orderId,
    orderStatus
}: {
    orderId: string;
    disableEdit?: boolean;
    products: { quantity: number; productId: string; unitPrice: number }[];
    orderStatus: string;
}) {
    const router = useRouter();

    const [items, setItems] = useState<ProductWithDetails[]>(() =>
        products.map((item) => ({
            cartItem: {
                id: crypto.randomUUID(),
                productId: item.productId,
                quantity: item.quantity,
            },
            selected: true,
        })),
    );

    useEffect(() => {
        const fetchMissingProducts = async () => {
            const notFoundIds: string[] = [];

            const updatedItems = await Promise.all(
                items.map(async (item) => {
                    if (item.info) return item;

                    const response = await getProductInfo(
                        item.cartItem.productId,
                    );

                    if (
                        response.status === 404
                    ) {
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

    useEffect(() => {
        const handleDelete = async () => {
            if (orderStatus === 'done') return 

            await deleteOrder(orderId);
            router.push('/');
        };

        if (items.length === 0) {
            handleDelete();
        }
    }, [items, orderStatus]);

    const toggleSelect = (id: string) => {
        if (disableEdit) return;

        setItems((prev) =>
            prev.map((item) =>
                item.cartItem.id === id
                    ? { ...item, selected: !item.selected }
                    : item,
            ),
        );
    };

    return (
        <>
            {items.map((item) => (
                <CheckoutProductCard
                    key={item.cartItem.id}
                    item={item}
                    onToggle={() => toggleSelect(item.cartItem.id)}
                />
            ))}
        </>
    );
}

export function CancelButton() {
    const router = useRouter();
    const { addToast } = useToasts();
    const pathname = usePathname();

    return (
        <a
            href={pathname}
            onClick={async (e) => {
                e.preventDefault();
            }}
        >
            <button className='simple_button'>Cancelar compra</button>
        </a>
    );
}
export function EnableNotificationsButton() {
    const router = useRouter();
    const { addToast } = useToasts();
    const pathname = usePathname();

    return (
        <a
            href={pathname}
            onClick={async (e) => {
                e.preventDefault();
            }}
        >
            <button className='simple_button'>Receber Notificações</button>
        </a>
    );
}

export function PayButton ({
    userData,
    subtotal,
    subcard,
    cartJwt,
    address,
}: {
    userData: { email: string; fullname: string; cpf: string } | undefined;
    subtotal: number;
    subcard: number;
    cartJwt: string;
    address: JsonValue;
}) {
    const pathname = usePathname();
    const [showPayModal, setShowPayModal] = useState<boolean>(false)

    return (
        <>
            
            <button onClick={() => { setShowPayModal(true) }} className='simple_button'>Pagar</button>

            {showPayModal && (
                <PaymentModal
                    setShow={setShowPayModal}
                    userData={userData}
                    subcard={subcard}
                    subtotal={subtotal}
                    cartJwt={cartJwt}
                    address={address}
                />
            )}
        </>
    )
}