'use client';

import { DestroySession } from '@/actions/auth';
import Link from 'next/link';
import styles from './Header.module.css';
import { useRouter } from 'nextjs-toploader/app';
import { useEffect, useState } from 'react';

/** Mesmo nome de LOGGED_IN_COOKIE em src/lib/tokens.ts. */
const LOGGED_IN_COOKIE = 'logged_in';

const hasLoggedInCookie = () =>
    document.cookie
        .split(';')
        .some((c) => c.trim().startsWith(`${LOGGED_IN_COOKIE}=`));

export default function NavClientSide() {
    const router = useRouter();

    // PERFORMANCE: antes o servidor lia o cookie e buscava o usuário no banco
    // a cada página, o que impedia qualquer cache. Agora o Header só olha o
    // indicador de login no navegador. A sessão de verdade (cookie httpOnly)
    // continua sendo validada no carrinho, checkout e nas actions.
    const [clientChange, setClientChange] = useState<boolean>(false);

    useEffect(() => {
        setClientChange(hasLoggedInCookie());
    }, []);

    return (
        <>
            {!clientChange && (
                <>
                    <Link href={'/sso/login'}>
                        <img
                            src={'/images/icons/login.png'}
                            alt=''
                            width={22}
                            height={22}
                        />
                        Entrar
                    </Link>

                    <Link href={'/sso/register'}>
                        <img
                            src={'/images/icons/register.png'}
                            alt=''
                            width={22}
                            height={22}
                        />
                        <span className={styles.label_small}>Cadastre-se</span>
                    </Link>
                </>
            )}

            {clientChange && (
                <button
                    type='button'
                    onClick={async () => {
                        await DestroySession();

                        setClientChange(false);
                        router.refresh();

                        document.querySelector('#item_list')?.remove();
                    }}
                >
                    <img
                        src={'/images/icons/login.png'}
                        alt=''
                        width={22}
                        height={22}
                    />
                    Sair
                </button>
            )}

            <Link href={'/carrinho'} className={styles.cart}>
                <img
                    src={'/images/icons/add-to-cart.png'}
                    alt=''
                    width={22}
                    height={22}
                />
                Carrinho
            </Link>
        </>
    );
}
