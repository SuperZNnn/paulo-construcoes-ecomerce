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

    // Só com o token do e-mail ou sendo o dono logado.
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
                adjustedAt={findOrder.itemsAdjustedAt?.toISOString() ?? null}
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

            {/* Linha do tempo do status do pedido. */}
            <ol
                aria-label='Situação do pedido'
                className={`${styles.order_status} ${findOrder.status === 'canceled' ? styles.canceled : ''}`}
            >
                {[
                    {
                        label: 'Em análise',
                        desc: 'A loja confere estoque e frete',
                        ok: ['pending', 'pay_pending', 'sent', 'paid', 'done'],
                    },
                    {
                        label: ['paid', 'sent', 'done'].includes(
                            findOrder.status,
                        )
                            ? 'Pago'
                            : 'Aguardando pagamento',
                        desc: 'Pix ou cartão',
                        ok: ['pay_pending', 'paid', 'sent', 'done'],
                    },
                    {
                        label: 'Aguardando envio',
                        desc: 'Separando seus produtos',
                        ok: ['paid', 'sent', 'done'],
                    },
                    {
                        label: 'Enviado',
                        desc: 'Saiu para entrega / pronto',
                        ok: ['sent', 'done'],
                    },
                    {
                        label: 'Pedido concluído',
                        desc: 'Obrigado pela compra!',
                        ok: ['done'],
                    },
                ].map((stage, index) => {
                    const ok = stage.ok.includes(findOrder.status);
                    return (
                        <li
                            key={index}
                            className={`${styles.stage} ${ok ? styles.ok : ''}`}
                        >
                            <span className={styles.dot} aria-hidden='true'>
                                {ok ? '✓' : index + 1}
                            </span>
                            <strong>{stage.label}</strong>
                            <small>{stage.desc}</small>
                        </li>
                    );
                })}
            </ol>

            {findOrder.status === 'pending' && (
                <ApprovalCountdown
                    createdAt={findOrder.createdAt.toISOString()}
                />
            )}

            {findOrder.itemsOriginal != null && (
                <div className={styles.adjusted} role='status'>
                    <strong>Seu pedido foi alterado</strong>
                    <p>
                        Por falta de estoque, foi necessário alterar alguns
                        itens do seu pedido. Os produtos removidos ou com a
                        quantidade reduzida estão marcados abaixo, e o valor
                        já foi atualizado — você só paga pelo que vai receber.
                    </p>
                </div>
            )}

            <div
                className={eStyles.product_list}
                style={{ marginTop: '2vh' }}
            >
                {/* key: a lista guarda os itens em estado; quando a loja
                    altera o pedido, recria com as quantidades novas. */}
                <CardProductList
                    key={JSON.stringify([
                        findOrder.items,
                        findOrder.itemsOriginal,
                    ])}
                    disableEdit
                    products={findOrder.items as any}
                    originalProducts={findOrder.itemsOriginal}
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
                className={cStyles.finish_payment}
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
                        orderKey={findOrder.cancelKey}
                        userData={user}
                        shipping={findOrder.shipping}
                    />
                )}
            </div>
        </section>
    );
}
