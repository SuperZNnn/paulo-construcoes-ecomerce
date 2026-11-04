import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import Image from 'next/image';
import { FinishForm } from './client';
import styles from '../login/sso.module.css';
import { verifyToken } from '@/lib/tokens';

export default async function () {
    const cookie = (await cookies()).get('toFinished');
    if (!cookie) redirect('/sso/register');

    const verify = await verifyToken({
        token: cookie.value,
        typ: 'finishregister',
    });
    if (!verify.success) redirect('/sso/register');

    return (
        <main className={`${styles.main} normal_main`}>
            <section className={`${styles.logo_area} flex_container column`}>
                <Image
                    src={'/images/logo.png'}
                    width={256}
                    height={256}
                    alt='Logo da Loja Paulo Construções'
                />
                <h1>Paulo Construções</h1>
            </section>

            <FinishForm />
        </main>
    );
}
