import type { Metadata } from 'next';
import { CartData } from '@/actions/commerce';
import { DestroySessionComp } from '@/components/Client/session';
import { prisma } from '@/lib/prisma';
import { verifyToken } from '@/lib/tokens';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Countdown from './countdown';
import styles from './cart.module.css';
import { CartList, FinishButton } from './clientside';
import PurchaseSteps from '@/components/PurchaseSteps';
import Link from 'next/link';

// SEO: página privada, não deve aparecer no Google.
export const metadata: Metadata = {
    title: 'Carrinho',
    robots: { index: false, follow: false },
};

export default async function () {
    let cart: CartData[] = [];
    let exp: number | undefined;
    let hasSession: boolean = false;

    const sessionToken = (await cookies()).get('session');
    if (sessionToken) {
        const result = await verifyToken({
            token: sessionToken.value,
            typ: 'session',
        });
        if (!result.success) redirect('/sso/auth');

        const tokenData = result.data as { email: string };

        const user = await prisma.user.findUnique({
            where: {
                email: tokenData.email,
            },
        });
        if (!user) {
            return <DestroySessionComp />;
        }

        const userCart = await prisma.clientCart.findMany({
            where: { userEmail: user.email },
        });
        cart = userCart;
        hasSession = true;
    } else {
        const cartToken = (await cookies()).get('cart');
        if (cartToken) {
            const result = await verifyToken({
                token: cartToken.value,
                typ: 'cart',
            });
            if (result.success) {
                cart = ((result.data as any).cart as CartData[]) ?? [];
                exp = (result.data as any).exp;
            }
        }
    }

    return (
        <section className={styles.section}>
            <PurchaseSteps current={1} />

            <header className={styles.page_header}>
                <h1>Seu carrinho</h1>

                {!hasSession && cart.length > 0 && (
                    <p>
                        Você não possui cadastro!
                        <br />
                        {exp && (
                            <>
                                Seu carrinho vai expirar em:{' '}
                                <b>
                                    <Countdown expiresAt={exp} />
                                </b>
                            </>
                        )}
                    </p>
                )}
            </header>

            {cart.length === 0 ? (
                <div className={styles.empty}>
                    <p>Seu carrinho está vazio.</p>
                    <Link prefetch={false} href='/' className='simple_button flex_container'>
                        Ver produtos
                    </Link>
                </div>
            ) : (
                <>
                    <section id='item_list' className={styles.item_list}>
                        <CartList data={cart} />
                    </section>

                    <div className={styles.finish_payment}>
                        <p className={styles.finish_hint}>
                            Você ainda não paga agora: primeiro a loja confere
                            estoque e frete.
                        </p>
                        <FinishButton />
                    </div>
                </>
            )}
        </section>
    );
}
