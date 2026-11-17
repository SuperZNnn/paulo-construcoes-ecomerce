import type { Metadata } from 'next';
import eStyles from '@/app/(client)/finalizarpagamento/finishpayment.module.css';
import cStyles from '@/app/(client)/carrinho/cart.module.css';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import styles from './orderstyles.module.css';
import Image from 'next/image';
import {
    CancelButton,
    CardProductList,
    EnableNotificationsButton,
    OrderStatusWatcher,
    ApprovalCountdown,
    PayButton,
} from './client';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/tokens';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';

// SEO: página privada, não deve aparecer no Google.
export const metadata: Metadata = {
    title: 'Pedido',
    robots: { index: false, follow: false },
};

export default async function ({
    searchParams,
}: {
    searchParams: Promise<{ id?: string; token?: string }>;
}) {
    const { id, token } = await searchParams;
    if (!id || typeof id !== 'string') redirect('/');

    const findOrder = await prisma.order.findUnique({
        where: { id },
    });
    if (!findOrder) redirect('/');

    const session = (await cookies()).get('session');
    let user: { email: string; fullname: string; cpf: string } | undefined;

    if (session) {
        const verifySession = await verifyToken({
            token: session.value!,
            typ: 'session',
        });

        // SEGURANÇA: antes era `if (verifySession)`, que é sempre verdadeiro.
        if (verifySession.success) {
            const findUser = await prisma.user.findUnique({
                where: { email: (verifySession.data as any).email },
            });
            if (findUser) {
                user = {
                    email: findUser.email,
                    fullname: findUser.name,
                    cpf: findUser.cpf,
                };
            }
        }
    }

    // SEGURANÇA: antes qualquer pessoa com o ID via itens, endereço e telefone
    // do pedido. Agora precisa do token do e-mail OU ser o dono logado.
    const havePerm =
        (typeof token === 'string' && findOrder.cancelKey === token) ||
        (!!user && user.email === findOrder.customerEmail);
    if (!havePerm) redirect('/');

    return (
        <section className={`${eStyles.section}`}>
            {/* Atualiza sozinha quando o admin autoriza ou o pagamento cai. */}
            <OrderStatusWatcher
                orderId={findOrder.id}
                cancelKey={findOrder.cancelKey}
                status={findOrder.status}
            />

            <h2>
                <span
                    style={{
                        textDecoration:
                            findOrder.status === 'canceled'
                                ? 'line-through'
                                : '',
                    }}
                >
                    {findOrder.status === 'done'
                        ? 'Obrigado por comprar conosco!'
                        : 'Acompanhe sua compra'}
                </span>{' '}
                <span style={{ fontSize: '1rem' }}>
                    {findOrder.status === 'canceled' ? 'Pedido Cancelado' : ''}
                </span>
            </h2>

            <div className={`${styles.order_status} flex_container`}>
                <div
                    className={`${styles.stage} ${['pending', 'pay_pending', 'sent', 'paid', 'done'].includes(findOrder.status) ? styles.ok : ''} flex_container column clear`}
                >
                    <img
                        src={'/images/icons/search.png'}
                        width={48}
                        height={48}
                        alt='Em analise'
                    />

                    <p>Em analise</p>
                </div>

                <div
                    className={`${styles.bar} ${['pay_pending', 'paid', 'sent', 'done'].includes(findOrder.status) ? styles.ok : ''}`}
                />

                <div
                    className={`${styles.stage} ${['pay_pending', 'paid', 'sent', 'done'].includes(findOrder.status) ? styles.ok : ''} flex_container column clear`}
                >
                    <img
                        src={'/images/icons/chain.png'}
                        width={48}
                        height={48}
                        alt='Aguardando pagamento'
                    />

                    <p>
                        {['paid', 'sent', 'done'].includes(findOrder.status)
                            ? 'Pago'
                            : 'Aguardando pagamento'}
                    </p>
                </div>

                <div
                    className={`${styles.bar} ${['paid', 'sent', 'done'].includes(findOrder.status) ? styles.ok : ''}`}
                />

                <div
                    className={`${styles.stage} ${['paid', 'sent', 'done'].includes(findOrder.status) ? styles.ok : ''} flex_container column clear`}
                >
                    <img
                        src={'/images/icons/login.png'}
                        width={48}
                        height={48}
                        alt='Aguardando envio'
                    />

                    <p>Aguardando envio</p>
                </div>

                <div
                    className={`${styles.bar} ${['sent', 'done'].includes(findOrder.status) ? styles.ok : ''}`}
                />

                <div
                    className={`${styles.stage} ${['sent', 'done'].includes(findOrder.status) ? styles.ok : ''} flex_container column clear`}
                >
                    <img
                        src={'/images/icons/login.png'}
                        width={48}
                        height={48}
                        alt='Enviado'
                    />

                    <p>Enviado</p>
                </div>

                <div
                    className={`${styles.bar} ${['done'].includes(findOrder.status) ? styles.ok : ''}`}
                />

                <div
                    className={`${styles.stage} ${['done'].includes(findOrder.status) ? styles.ok : ''} flex_container column clear`}
                >
                    <img
                        src={'/images/icons/register.png'}
                        width={48}
                        height={48}
                        alt='Pedido concluído'
                    />

                    <p>Pedido concluído</p>
                </div>
            </div>

            {findOrder.status === 'pending' && (
                <ApprovalCountdown
                    createdAt={findOrder.createdAt.toISOString()}
                />
            )}

            <div
                className={`${eStyles.product_list} flex_container column`}
                style={{ marginTop: '2vh' }}
            >
                <CardProductList
                    disableEdit
                    products={findOrder.items as any}
                    orderId={findOrder.id}
                    orderStatus={findOrder.status}
                    cancelKey={findOrder.cancelKey}
                />
                {findOrder.shipping !== 0 && (
                    <p
                        style={{
                            fontFamily: 'var(--font-inter)',
                            marginTop: '1vh',
                        }}
                    >
                        Frete:{' '}
                        <b>
                            {formatCurrencyWithLeadingZero(findOrder.shipping)}
                        </b>
                    </p>
                )}
            </div>

            <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=143x143&data=${encodeURIComponent(`${process.env.NEXT_PUBLIC_ADMIN_URL}/dashboard/a/pedidos_ver?order=${findOrder.id}`)}&bgcolor=f2f2f2&color=0d0d0d`}
                height={148}
                width={148}
                alt='Qrcode do pedido'
                className={styles.adminqrc}
            />

            <div
                className={`${cStyles.finish_payment} flex_container`}
                style={{ gap: '1vh' }}
            >
                {findOrder.status !== 'canceled' &&
                    findOrder.status !== 'sent' &&
                    findOrder.status !== 'done' && (
                        <CancelButton
                            cancelKey={findOrder.cancelKey}
                            orderId={id!}
                        />
                    )}

                {findOrder.status !== 'canceled' &&
                    findOrder.status !== 'done' && (
                        <EnableNotificationsButton
                            orderId={findOrder.id}
                            cancelKey={findOrder.cancelKey}
                        />
                    )}

                {findOrder.status === 'pay_pending' && (
                    <PayButton
                        userPhone={findOrder.customerNumber}
                        address={findOrder.address}
                        subtotal={findOrder.totalAmount}
                        subcard={findOrder.totalAmountCard}
                        cartJwt={findOrder.id}
                        userData={user}
                        shipping={findOrder.shipping}
                    />
                )}
            </div>
        </section>
    );
}
