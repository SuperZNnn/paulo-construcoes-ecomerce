'use client';

import { DestroySession } from '@/actions/auth';
import Link from 'next/link';
import { useRouter } from 'nextjs-toploader/app';
import { useState } from 'react';

export default function NavClientSide({ user }: { user: boolean }) {
    const router = useRouter();

    const [clientChange, setClientChange] = useState<boolean>(user);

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
