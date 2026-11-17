import Menu from '../Menu';
import styles from './Header.module.css';
import Link from 'next/link';
import NavClientSide from './clientside';
import CodeSearch from './codesearch';

export default function MainHeader() {
    return (
        <header className={`${styles.header}`}>
            <section className={`${styles.main_info} flex_container between`}>
                <div className='flex_container'>
                    <Menu />

                    <Link href={'/'} style={{ marginTop: '1vh' }}>
                        <img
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
                <div className={`${styles.code_search} flex_container`}>
                    <CodeSearch />
                </div>

                <section className={`${styles.client_controls} flex_container`}>
                    {/* PERFORMANCE: login lido no navegador (ver clientside.tsx). */}
                    <NavClientSide />
                </section>
            </nav>
        </header>
    );
}
