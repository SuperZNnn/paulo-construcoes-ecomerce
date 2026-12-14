import Link from 'next/link';
import styles from './Footer.module.css';

const PHONE_DISPLAY = '(81) 99258-8252';
const PHONE_DIGITS = '5581992588252';
const ADDRESS = 'Praça Prof. José Mendes, 54';
const CITY = 'Timbaúba - PE';

// Créditos exigidos pela licença gratuita do Flaticon.
const ICON_CREDITS = [
    {
        label: 'Register',
        href: 'https://www.flaticon.com/free-icon/register_9428917',
    },
    {
        label: 'Login',
        href: 'https://www.flaticon.com/free-icon/login_10405578',
    },
    {
        label: 'Search',
        href: 'https://www.flaticon.com/free-icon/search_3031293',
    },
    {
        label: 'Copy link',
        href: 'https://www.flaticon.com/free-icons/copy-link',
    },
    {
        label: 'Add to cart',
        href: 'https://www.flaticon.com/search?word=add%20to%20cart',
    },
];

export default function Footer() {
    return (
        <footer className={styles.footer}>
            <div className={`${styles.columns} flex_container clear`} style={{ justifyContent: 'center' }}>
                <section>
                    <h4>Contato</h4>
                    <p>
                        <a href={`tel:+${PHONE_DIGITS}`}>{PHONE_DISPLAY}</a>
                    </p>
                    <p>
                        <a
                            href={`https://wa.me/${PHONE_DIGITS}`}
                            target='_blank'
                            rel='noopener noreferrer'
                        >
                            Falar no WhatsApp
                        </a>
                    </p>
                </section>

                <section>
                    <h4>Localização</h4>
                    <p>
                        <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${ADDRESS}, ${CITY}`)}`}
                            target='_blank'
                            rel='noopener noreferrer'
                        >
                            {ADDRESS}
                        </a>
                    </p>
                    <p>{CITY}</p>
                </section>

                <section>
                    <h4>Institucional</h4>
                    <p>
                        <Link prefetch={false} href='/termos'>Termos de Serviço</Link>
                    </p>
                </section>
            </div>

            <div className={styles.credits}>
                <p>
                    Ícones criados por Surang, Uniconlabs, Iconbox e Freepik —{' '}
                    <a
                        href='https://www.flaticon.com/'
                        target='_blank'
                        rel='noopener noreferrer'
                    >
                        Flaticon
                    </a>
                    :{' '}
                    {ICON_CREDITS.map((icon, index) => (
                        <span key={icon.href}>
                            <a
                                href={icon.href}
                                title={`${icon.label} icons`}
                                target='_blank'
                                rel='noopener noreferrer'
                            >
                                {icon.label}
                            </a>
                            {index < ICON_CREDITS.length - 1 ? ', ' : ''}
                        </span>
                    ))}
                </p>

                <p>
                    © {new Date().getFullYear()} Paulo Construções — CNPJ
                    05.075.674/0001-79
                </p>
            </div>
        </footer>
    );
}
