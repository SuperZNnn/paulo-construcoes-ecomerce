'use client';

import styles from './Search.module.css';
import { usePathname, useRouter } from 'next/navigation';

export default function ClientSearch() {
    const router = useRouter();
    const pathname = usePathname();

    return (
        <div className={`${styles.input_container} flex_container`}>
            <input placeholder='Buscar' className={styles.input} />

            <button
                title='Pesquisar'
                onClick={() => {
                    router.push(
                        `${process.env.NEXT_PUBLIC_APP_URL}${pathname}?search=${document.querySelector<HTMLInputElement>(`.${styles.input}`)!.value}`,
                    );
                }}
            >
                <img
                    src={'/images/icons/search.png'}
                    width={20}
                    height={20}
                    alt='Pesquisar'
                />
            </button>
        </div>
    );
}
