import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import styles from '../login/sso.module.css';
import Image from 'next/image';
import ResetPasswordForm from './client';
import { verifyToken } from '@/lib/tokens';

export default async function () {
    const cookie = (await cookies()).get('resetPass');
    if (!cookie) redirect('/sso/login');

    const verify = await verifyToken({ token: cookie.value, typ: 'resetpass' });
    if (!verify.success) redirect('/sso/login');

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

            <ResetPasswordForm />
        </main>
    );
}
