'use client';

import { DestroySession } from '@/actions/auth';
import Link from 'next/link';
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
                </>
            )}

            {clientChange && (
                <a
                    href={'/'}
                    onClick={async (e) => {
                        e.preventDefault();

                        await DestroySession();

                        setClientChange(false);
                        router.refresh();

                        document.querySelector('#item_list')?.remove();
                    }}
                >
                    <button className='flex_container'>
                        <img
                            src={'/images/icons/login.png'}
                            alt='Cadastre-se'
                            width={24}
                            height={24}
                        />
                        Sair
                    </button>
                </a>
            )}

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
        </>
    );
}
