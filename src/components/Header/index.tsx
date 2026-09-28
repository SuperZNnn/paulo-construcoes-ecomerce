import Image from 'next/image';
import Menu from '../Menu';
import styles from './Header.module.css';
import Link from 'next/link';

export default function MainHeader() {
    return (
        <header className={`${styles.header}`}>
            <section className={`${styles.main_info} flex_container between`}>
                <div className='flex_container'>
                    <Menu />

                    <Image
                        src={'/images/logo.png'}
                        width={128}
                        height={128}
                        alt='Logo da loja Paulo Construções'
                        title='Paulo Construções'
                    />
                </div>

                <article className={`${styles.contact}`}>
                    <h3>Fale conosco</h3>
                    <p>(00) 00000-0000</p>
                </article>
            </section>

            <nav className={`${styles.nav} flex_container between`}>
                <div className={styles.step} />

                <section className={`${styles.client_controls} flex_container`}>
                    <Link href={'/sso/login'}>
                        <button className='flex_container'>
                            <img
                                src={'/images/icons/login.png'}
                                alt='Entrar'
                                width={24}
                                height={24}
                            />
                            Entrar
                        </button>
                    </Link>

                    {' | '}

                    <Link href={'/sso/register'}>
                        <button className='flex_container'>
                            <img
                                src={'/images/icons/register.png'}
                                alt='Cadastre-se'
                                width={24}
                                height={24}
                            />
                            Cadastre-se
                        </button>
                    </Link>

                    {' | '}

                    <Link href={'/carrinho'}>
                        <button className='flex_container'>
                            <img
                                src={'/images/icons/add-to-cart.png'}
                                alt='Cadastre-se'
                                width={24}
                                height={24}
                            />
                            Carrinho
                        </button>
                    </Link>
                </section>
            </nav>
        </header>
    );
}
