'use client';

import styles from './Search.module.css';

export default function ClientSearch() {
    return (
        <div className={`${styles.input_container} flex_container`}>
            <input placeholder='Buscar' className={styles.input} />

            <button title='Pesquisar'>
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
