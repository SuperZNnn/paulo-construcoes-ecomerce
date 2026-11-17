'use client';

// SEGURANÇA: deleteOrder foi removido (cancelava qualquer pedido sem autenticação).
import { CancelOrder, getProductInfo, updateCart } from '@/actions/commerce';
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
import { urlBase64ToUint8Array } from '@/utils/conveters';
import { ScheduleOrderNot } from '@/actions/notifications';
import { GetOrderStatus } from '@/actions/orders';
import oStyles from './orderstyles.module.css';

export function CardProductList({
    products,
    disableEdit,
    orderId,
    orderStatus,
    cancelKey,
}: {
    orderId: string;
    cancelKey?: string;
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

    useEffect(() => {
        const handleDelete = async () => {
            if (orderStatus === 'done') return;

            // SEGURANÇA: o cancelamento automático agora exige a cancelKey,
            // validada no servidor (antes qualquer um cancelava pelo ID).
            if (cancelKey) await CancelOrder(orderId, cancelKey);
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

export function CancelButton({
    cancelKey,
    orderId,
}: {
    cancelKey?: string;
    orderId: string;
}) {
    const { addToast, setDone } = useToasts();
    const [loading, setLoading] = useState<boolean>(false);

    const handleCancel = async () => {
        if (!cancelKey || loading) return;

        const toast = addToast({ text: 'Carregando!', type: 'loading' });
        setLoading(true);

        const response = await CancelOrder(orderId, cancelKey);

        setDone(toast!);
        setLoading(false);

        if (!response.success) {
            addToast({
                text:
                    ('error' in response && response.error) ||
                    'Erro ao cancelar pedido',
                type: 'err',
            });
        }
    };

    return (
        <button onClick={handleCancel} className='simple_button'>
            Cancelar compra
        </button>
    );
}

export function EnableNotificationsButton({
    orderId,
    cancelKey,
}: {
    orderId: string;
    cancelKey: string;
}) {
    const { addToast, setDone } = useToasts();

    const [loading, setLoading] = useState<boolean>(false);

    const handleActiveNot = async () => {
        if (loading) return;

        try {
            const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
            if (!vapidPublicKey) return;

            const permission = await Notification.requestPermission();
            if (permission !== 'granted') {
                addToast({ text: 'Permissão Negada!', type: 'err' });
                return;
            }

            const registration =
                await navigator.serviceWorker.register('/sw.js');
            await navigator.serviceWorker.ready;

            let subscription = await registration.pushManager.getSubscription();
            if (subscription) {
                await subscription.unsubscribe();
            }

            const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey,
            });

            setLoading(true);
            const toast = addToast({ text: 'Carregando!', type: 'loading' });

            const res = await ScheduleOrderNot({
                subscription: subscription.toJSON(),
                order: orderId,
                // SEGURANÇA: só quem tem a chave do pedido pode se inscrever.
                cancelKey,
            });
            setLoading(false);
            setDone(toast!);

            if (res.success) {
                addToast({ text: 'Notificação agendada!', type: 'success' });
            } else {
                addToast({ text: 'Erro ao agendar notificação', type: 'err' });
            }
        } catch {
            addToast({ text: 'Erro ao agendar notificação', type: 'err' });
        }
    };

    return (
        <button
            className='simple_button'
            onClick={handleActiveNot}
            disabled={loading}
        >
            Receber Notificações
        </button>
    );
}

export function PayButton({
    userData,
    subtotal,
    subcard,
    cartJwt,
    address,
    userPhone,
    shipping,
}: {
    userData: { email: string; fullname: string; cpf: string } | undefined;
    userPhone?: string;
    subtotal: number;
    subcard: number;
    cartJwt: string;
    shipping: number;
    address: JsonValue;
}) {
    const [showPayModal, setShowPayModal] = useState<boolean>(false);

    return (
        <>
            <button
                onClick={() => {
                    setShowPayModal(true);
                }}
                className='simple_button'
            >
                Pagar
            </button>

            {showPayModal && (
                <PaymentModal
                    shipping={shipping}
                    setShow={setShowPayModal}
                    userPhone={userPhone}
                    userData={userData}
                    subcard={subcard}
                    subtotal={subtotal}
                    cartJwt={cartJwt}
                    address={address}
                />
            )}
        </>
    );
}

/** Status em que vale a pena esperar uma mudança (admin ou pagamento). */
const WATCHED_STATUS = ['pending', 'pay_pending'];
const WATCH_INTERVAL_MS = 10 * 1000;
/** Para de consultar sozinha depois disso (volta ao focar a aba). */
const WATCH_MAX_MS = 60 * 60 * 1000;

const STATUS_TOASTS: Record<string, { text: string; type: 'success' | 'err' }> =
    {
        pay_pending: {
            text: 'Pedido autorizado! Você já pode pagar.',
            type: 'success',
        },
        paid: { text: 'Pagamento confirmado!', type: 'success' },
        sent: { text: 'Seu pedido foi enviado!', type: 'success' },
        done: { text: 'Pedido concluído!', type: 'success' },
        canceled: { text: 'O pedido foi cancelado.', type: 'err' },
    };

/**
 * Atualiza a página sozinha quando o pedido muda de status: autorizado pelo
 * admin (pending -> pay_pending) ou pago (webhook: pay_pending -> paid).
 *
 * PERFORMANCE: só consulta enquanto o pedido espera algo, a cada 10s, com a
 * aba visível, por no máximo 1h — e cada consulta lê só o status.
 */
export function OrderStatusWatcher({
    orderId,
    cancelKey,
    status,
}: {
    orderId: string;
    cancelKey: string;
    status: string;
}) {
    const router = useRouter();
    const { addToast } = useToasts();

    useEffect(() => {
        if (!WATCHED_STATUS.includes(status)) return;

        const startedAt = Date.now();
        let timer: ReturnType<typeof setTimeout> | undefined;
        let stopped = false;
        let checking = false;

        const check = async () => {
            if (stopped || checking) return;
            checking = true;
            try {
                const current = await GetOrderStatus(orderId, cancelKey);
                if (stopped || !current || current === status) return;

                stopped = true;
                const toast = STATUS_TOASTS[current];
                if (toast) addToast(toast);
                router.refresh();
            } catch {
                // Falha de rede: tenta de novo no próximo ciclo.
            } finally {
                checking = false;
            }
        };

        const schedule = () => {
            clearTimeout(timer);
            if (stopped || document.hidden) return;
            if (Date.now() - startedAt > WATCH_MAX_MS) return;

            timer = setTimeout(async () => {
                await check();
                schedule();
            }, WATCH_INTERVAL_MS);
        };

        // Voltou para a aba: confere na hora e retoma as consultas.
        const onVisibility = () => {
            if (document.hidden) {
                clearTimeout(timer);
                return;
            }
            check().then(schedule);
        };

        document.addEventListener('visibilitychange', onVisibility);
        schedule();

        return () => {
            stopped = true;
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [orderId, cancelKey, status]);

    return null;
}

/** Prazo prometido para a loja aprovar o pedido. */
const APPROVAL_WINDOW_MS = 5 * 60 * 1000;

/**
 * Pedido em análise: mostra "será aprovado em até 5 minutos" com contagem
 * regressiva a partir da hora em que o pedido foi criado. A página já se
 * atualiza sozinha quando o pedido é aprovado (OrderStatusWatcher).
 */
export function ApprovalCountdown({ createdAt }: { createdAt: string }) {
    const deadline = new Date(createdAt).getTime() + APPROVAL_WINDOW_MS;
    // null até montar no navegador (evita diferença servidor x navegador).
    const [remaining, setRemaining] = useState<number | null>(null);

    useEffect(() => {
        const update = () => setRemaining(Math.max(deadline - Date.now(), 0));
        update();

        const interval = setInterval(() => {
            update();
            if (Date.now() >= deadline) clearInterval(interval);
        }, 1000);

        return () => clearInterval(interval);
    }, [deadline]);

    const late = remaining !== null && remaining <= 0;
    const totalSeconds = Math.ceil((remaining ?? APPROVAL_WINDOW_MS) / 1000);
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const seconds = String(totalSeconds % 60).padStart(2, '0');

    return (
        <div
            className={`${oStyles.approval} flex_container column`}
            role='status'
            aria-live='polite'
        >
            {late ? (
                <>
                    <p>
                        Seu pedido está levando um pouco mais que o normal para
                        ser aprovado.
                    </p>
                    <small>
                        Assim que for aprovado, esta página atualiza sozinha.
                    </small>
                </>
            ) : (
                <>
                    <p>Seu pedido será aprovado em até 5 minutos.</p>
                    <strong>
                        {remaining === null ? '--:--' : `${minutes}:${seconds}`}
                    </strong>
                    <small>
                        Esta página atualiza sozinha quando for aprovado.
                    </small>
                </>
            )}
        </div>
    );
}
