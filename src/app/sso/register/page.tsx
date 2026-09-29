import Image from 'next/image';
import styles from '../login/sso.module.css';
import { RegisterForm } from './clientside';

export default function Login() {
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

            <RegisterForm />
        </main>
    );
}
