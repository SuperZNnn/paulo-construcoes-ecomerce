import styles from './Header.module.css';
import Link from 'next/link';
import NavClientSide from './clientside';
import ClientSearch from '../MainPage/ClientSearch';

const WHATSAPP_URL = 'https://wa.me/5581992588252';

export default function MainHeader() {
    return (
        <header className={styles.header}>
            {/* Faixa de avisos: o que o cliente mais precisa saber. */}
            <div className={styles.topbar}>
                <div className={`page_container ${styles.topbar_inner}`}>
                    <span className={styles.topbar_item}>
                        <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
                            <path d='M3 9l9-6 9 6v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z' />
                            <path d='M9 21V12h6v9' />
                        </svg>
                        Retire na loja ou receba em Timbaúba - PE
                    </span>
                    <span className={`${styles.topbar_item} ${styles.hide_small}`}>
                        <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
                            <path d='M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6' />
                        </svg>
                        Menor preço pagando à vista no Pix
                    </span>
                    <a
                        className={`${styles.topbar_item} ${styles.hide_small}`}
                        href={WHATSAPP_URL}
                        target='_blank'
                        rel='noopener noreferrer'
                    >
                        <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
                            <path d='M21 12a8 8 0 0 1-11.8 7L3 21l2-6A8 8 0 1 1 21 12z' />
                        </svg>
                        Dúvidas? WhatsApp (81) 99258-8252
                    </a>
                </div>
            </div>

            <div className={`page_container ${styles.main}`}>
                <Link prefetch={false}
                    href={'/'}
                    className={styles.logo}
                    aria-label='Paulo Construções – página inicial'
                >
                    <img
                        src={'/images/logo.png'}
                        width={128}
                        height={128}
                        alt='Logo da loja Paulo Construções'
                        title='Paulo Construções'
                    />
                </Link>

                <div className={styles.search}>
                    <ClientSearch />
                </div>

                <nav
                    aria-label='Conta e carrinho'
                    className={styles.client_controls}
                >
                    {/* Login lido no navegador (ver clientside.tsx). */}
                    <NavClientSide />
                </nav>
            </div>
        </header>
    );
}
