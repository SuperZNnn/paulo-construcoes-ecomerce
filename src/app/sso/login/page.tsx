import Image from 'next/image';
import styles from './sso.module.css';
import { LoginForm } from './clientside';

export default function Login({ fgPassword }: { fgPassword?: boolean }) {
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

            <LoginForm fgPassword={fgPassword} />
        </main>
    );
}
