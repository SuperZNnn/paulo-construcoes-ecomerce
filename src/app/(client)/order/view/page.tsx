import eStyles from '@/app/(client)/finalizarpagamento/finishpayment.module.css';
import cStyles from '@/app/(client)/carrinho/cart.module.css';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import styles from './orderstyles.module.css';
import Image from 'next/image';
import { CancelButton, CardProductList, EnableNotificationsButton, PayButton } from './client';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/tokens';

export default async function ({
    searchParams,
}: {
    searchParams: Promise<{ id?: string; token?: string }>;
}) {
    const { id, token } = await searchParams;

    const findOrder = await prisma.order.findUnique({
        where: { id },
    });
    if (!findOrder) redirect('/');

    const havePerm = findOrder.cancelKey === token;

    const session = (await cookies()).get('session');
    let user: { email: string; fullname: string; cpf: string } | undefined;

    if (session) {
        const verifySession = await verifyToken({ token: session.value! });

        if (verifySession) {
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

    return (
        <section className={`${eStyles.section}`}>
            <h2>
                <span
                    style={{
                        textDecoration:
                            findOrder.status === 'canceled'
                                ? 'line-through'
                                : '',
                    }}
                >
                    Acompanhe sua compra
                </span>{' '}
                <span style={{ fontSize: '1rem' }}>
                    {findOrder.status === 'canceled' ? 'Pedido Cancelado' : ''}
                </span>
            </h2>

            <div className={`${styles.order_status} flex_container`}>
                <div
                    className={`${styles.stage} ${['pending', 'pay_pending', 'paid', 'done'].includes(findOrder.status) ? styles.ok : ''} flex_container column clear`}
                >
                    <Image
                        src={'/images/icons/search.png'}
                        width={48}
                        height={48}
                        alt='Em analise'
                    />

                    <p>Em analise</p>
                </div>

                <div
                    className={`${styles.bar} ${['pay_pending', 'paid', 'done'].includes(findOrder.status) ? styles.ok : ''}`}
                />

                <div
                    className={`${styles.stage} ${['pay_pending', 'paid', 'done'].includes(findOrder.status) ? styles.ok : ''} flex_container column clear`}
                >
                    <Image
                        src={'/images/icons/chain.png'}
                        width={48}
                        height={48}
                        alt='Aguardando pagamento'
                    />

                    <p>Aguardando pagamento</p>
                </div>

                <div
                    className={`${styles.bar} ${['paid', 'done'].includes(findOrder.status) ? styles.ok : ''}`}
                />

                <div
                    className={`${styles.stage} ${['paid', 'done'].includes(findOrder.status) ? styles.ok : ''} flex_container column clear`}
                >
                    <Image
                        src={'/images/icons/login.png'}
                        width={48}
                        height={48}
                        alt='Aguardando envio'
                    />

                    <p>Aguardando envio</p>
                </div>

                <div
                    className={`${styles.bar} ${['done'].includes(findOrder.status) ? styles.ok : ''}`}
                />

                <div
                    className={`${styles.stage} ${['done'].includes(findOrder.status) ? styles.ok : ''} flex_container column clear`}
                >
                    <Image
                        src={'/images/icons/register.png'}
                        width={48}
                        height={48}
                        alt='Pedido concluído'
                    />

                    <p>Pedido concluído</p>
                </div>
            </div>

            <div
                className={`${eStyles.product_list} flex_container column`}
                style={{ marginTop: '2vh' }}
            >
                <CardProductList
                    disableEdit
                    products={findOrder.items as any}
                    orderId={findOrder.id}
                    orderStatus={findOrder.status}
                />
            </div>

            
                <div className={`${cStyles.finish_payment} flex_container`} style={{ gap: '1vh' }}>
                    {havePerm && (<CancelButton />)}

                    {findOrder.status !== 'canceled' && <EnableNotificationsButton />}

                    {findOrder.status === 'pay_pending' && <PayButton
                        address={findOrder.address}
                        subtotal={findOrder.totalAmount}
                        subcard={findOrder.totalAmountCard}
                        cartJwt={findOrder.id}
                        userData={user}
                    />}
                </div>
            
        </section>
    );
}
