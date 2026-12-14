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

    // O Header só lê o indicador de login (cookie não sensível) no navegador, para
    // as páginas públicas poderem ficar em cache. A sessão de verdade (cookie
    // httpOnly) é validada no carrinho, no checkout e nas actions.
    const [clientChange, setClientChange] = useState<boolean>(false);

    useEffect(() => {
        setClientChange(hasLoggedInCookie());
    }, []);

    return (
        <>
            {!clientChange && (
                <>
                    <Link prefetch={false} href={'/sso/login'}>
                        <img
                            src={'/images/icons/login.png'}
                            alt=''
                            width={22}
                            height={22}
                        />
                        Entrar
                    </Link>

                    <Link prefetch={false} href={'/sso/register'}>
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

            <Link prefetch={false} href={'/carrinho'} className={styles.cart}>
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
