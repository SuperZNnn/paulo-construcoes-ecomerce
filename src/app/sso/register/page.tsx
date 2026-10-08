import Image from 'next/image';
import styles from '../login/sso.module.css';
import { RegisterForm } from './clientside';
import { Suspense } from 'react';
import Loading from '@/components/loading';

export default function Login() {
    return (
        <Suspense fallback={<Loading />}>
            <main className={`${styles.main} normal_main`}>
                <section
                    className={`${styles.logo_area} flex_container column`}
                >
                    <Image
                        src={'/images/logo.png'}
                        width={256}
                        height={256}
                        alt='Logo da Loja Paulo Construções'
                    />
                    <h1>Paulo Construções</h1>
                </section>

                <RegisterForm />
            </main>
        </Suspense>
    );
}
