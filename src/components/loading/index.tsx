import Image from 'next/image';
import styles from './loading.module.css';

export default function Loading() {
    return (
        <main className={`${styles.main} normal_main column`}>
            <img
                src={'/images/logo.png'}
                height={512}
                width={512}
                alt='Logo da Loja Paulo Construções'
                style={{ marginTop: '-20vh' }}
            />
            <h1>Paulo Construções</h1>

            <div className={styles.loader} />
        </main>
    );
}
