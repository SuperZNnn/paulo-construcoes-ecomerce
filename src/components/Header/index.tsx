import Image from 'next/image';
import Menu from '../Menu';
import styles from './Header.module.css';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/tokens';
import { prisma } from '@/lib/prisma';
import { DestroySessionComp } from '../Client/session';
import { Suspense } from 'react';
import NavClientSide from './clientside';

export default function MainHeader() {
    return (
        <header className={`${styles.header}`}>
            <section className={`${styles.main_info} flex_container between`}>
                <div className='flex_container'>
                    <Menu />

                    <Link href={'/'} style={{ marginTop: '1vh' }}>
                        <Image
                            src={'/images/logo.png'}
                            width={128}
                            height={128}
                            alt='Logo da loja Paulo Construções'
                            title='Paulo Construções'
                        />
                    </Link>
                </div>

                <article className={`${styles.contact}`}>
                    <h3>Fale conosco</h3>
                    <p>
                        (81) 99258-8252
                        <br />
                        Praça Prof. José Mendes, 54
                    </p>
                    <p></p>
                </article>
            </section>

            <nav className={`${styles.nav} flex_container between`}>
                <div className={styles.step} />

                <section className={`${styles.client_controls} flex_container`}>
                    <Suspense>
                        <LoadNav />
                    </Suspense>
                </section>
            </nav>
        </header>
    );
}

const LoadNav = async () => {
    const sessionToken = (await cookies()).get('session');

    let user;

    if (sessionToken) {
        const result = await verifyToken({
            token: sessionToken.value,
            typ: 'session',
        });
        // SEGURANÇA: antes seguia mesmo com token inválido.
        if (!result.success) return <DestroySessionComp />;

        const tokenData = result.data as { email: string };

        user = await prisma.user.findUnique({
            where: {
                email: tokenData.email,
            },
        });
        if (!user) {
            return <DestroySessionComp />;
        }
    }

    return <NavClientSide user={!!user} />;
};
