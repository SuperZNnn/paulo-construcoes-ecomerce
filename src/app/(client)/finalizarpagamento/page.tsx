import type { Metadata } from 'next';
import { CartData } from '@/actions/commerce';
import { verifyToken } from '@/lib/tokens';
import { redirect } from 'next/navigation';
import styles from './finishpayment.module.css';
import ShareButton from '@/components/ProductPage/share';
import FinishPaymentClientSide from './clientside';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import PurchaseSteps from '@/components/PurchaseSteps';
import { getLojaAberta } from '@/lib/loja';

// SEO: página privada, não deve aparecer no Google.
export const metadata: Metadata = {
    title: 'Finalizar pagamento',
    robots: { index: false, follow: false },
};

export default async function ({
    searchParams,
}: {
    searchParams: Promise<{ cart?: string; shared?: string }>;
}) {
    const { cart, shared } = await searchParams;
    if (!cart) redirect('/carrinho');

    const getCart = await verifyToken({ token: cart, typ: 'cart' });
    if (!getCart.success) redirect('/carrinho');

    const cartData = (getCart.data as any).cart as CartData[];
    const lojaAberta = await getLojaAberta();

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

    return (
        <section className={`${styles.section}`}>
            <PurchaseSteps current={2} />

            <h2>Finalize sua compra</h2>

            <article className={styles.buydata}>
                <header>
                    <p
                        style={{
                            fontFamily: 'var(--font-inter)',
                            fontSize: '.8rem',
                        }}
                    >
                        {shared
                            ? 'Você está em um carrinho compartilhado!'
                            : 'Você pode compartilhar seu carrinho!'}
                    </p>
                    {!shared && (
                        <div className={`${styles.share}`}>
                            <ShareButton type='copy' />
                        </div>
                    )}
                </header>

                {lojaAberta ? (
                    <FinishPaymentClientSide
                        products={cartData}
                        userData={user}
                    />
                ) : (
                    <p style={{ fontFamily: 'var(--font-inter)' }}>
                        A loja está fechada no momento e não está aceitando
                        pedidos. Tente novamente mais tarde!
                    </p>
                )}
            </article>
        </section>
    );
}
