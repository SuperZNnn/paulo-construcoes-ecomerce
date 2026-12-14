'use client';

import { useForm } from 'react-hook-form';
import styles from './sso.module.css';
import * as Yup from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { TryLogin } from '@/actions/auth';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import ForgotPasswordModal from '@/components/ForgotPasswordModal';
import Image from 'next/image';
import { googleLogin } from '@/lib/firebase';
import { ValidateFirebaseToken } from '@/actions/firebase';
import { safeRedirect } from '@/utils/security';

export function LoginForm({ fgPassword }: { fgPassword?: boolean }) {
    const [loading, setLoading] = useState<boolean>(false);

    const schema = Yup.object({
        email: Yup.string().email('Inválido').required('Obrigatório'),
        password: Yup.string().required('Obrigatório'),
    });

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm({
        resolver: yupResolver(schema),
    });
    const { addToast, setDone } = useToasts();
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();

    // SEGURANÇA: ?redirect= só aceita caminhos internos (evita open redirect
    // para sites de phishing, ex.: ?redirect=https://site-falso.com).
    const rawRedirect = searchParams.get('redirect');
    const redirect = rawRedirect ? safeRedirect(rawRedirect) : null;

    const onSubmit = useCallback(
        async (data: { email: string; password: string }) => {
            if (loading) return;

            setLoading(true);
            const toast = addToast({
                text: 'Carregando Dados',
                type: 'loading',
            });

            const response = await TryLogin({
                email: data.email,
                password: data.password,
            });
            if (response.success) {
                addToast({ text: 'Successo!', type: 'success' });

                if (response.data.code === 'REDIRECT_2FA') {
                    router.push(
                        `/sso/twofactor${redirect ? `?redirect=${redirect}` : ''}`,
                    );

                    setDone(toast!);
                    return;
                }

                router.push('/');
            } else if (response.status === 401) {
                addToast({
                    text: 'E-mail e/ou senha incorretos!',
                    type: 'err',
                });
            } else if (response.status === 403) {
                addToast({
                    text: 'Finalize seu registro pelo seu E-mail!',
                    type: 'warn',
                });
            } else {
                addToast({ text: 'Erro interno', type: 'err' });
            }

            setDone(toast!);

            setLoading(false);
        },
        [loading],
    );

    const navigateWithParams = (path: string) => {
        const params = searchParams.toString();

        router.replace(params ? `${path}?${params}` : path);
    };

    const fireBaseLogin = async ({
        login,
        button,
    }: {
        login: string;
        button: EventTarget & HTMLButtonElement;
    }) => {
        button.disabled = true;
        const toast = addToast({ text: 'Carregando Dados', type: 'loading' });

        let res: Awaited<ReturnType<typeof ValidateFirebaseToken>>;
        try {
            res = await ValidateFirebaseToken(login);
        } catch (error) {
            console.error('Erro no login com Google:', error);
            setDone(toast!);
            addToast({
                text: 'Não foi possível entrar com o Google. Tente novamente.',
                type: 'err',
            });
            button.disabled = false;
            return;
        }
        setDone(toast!);

        if (res.status === 200) {
            addToast({ text: 'Sucesso!', type: 'success' });

            if (redirect) {
                router.push(redirect);
                return;
            }

            router.push('/');
        } else if (res.status === 201) {
            addToast({
                text: 'Por favor, termine seu registro! :D',
                type: 'success',
            });
            router.push(
                `/sso/finishregister${redirect ? `?redirect=${redirect}` : ''}`,
            );
        } else {
            addToast({
                text: res.data?.message || 'Erro Interno! Tente novamente.',
                type: 'err',
            });
            button.disabled = false;
        }
    };

    return (
        <>
            <form
                className={`${styles.form} flex_container column`}
                onSubmit={handleSubmit(onSubmit)}
            >
                <h2>Acesse sua conta</h2>

                <div className='input_group _100'>
                    <label htmlFor='email'>
                        E-mail{' '}
                        {errors.email && <span>{errors.email.message}</span>}
                    </label>
                    <input id='email' {...register('email')} />
                </div>
                <div className='input_group _100'>
                    <label htmlFor='password'>
                        Senha{' '}
                        {errors.password && (
                            <span>{errors.password.message}</span>
                        )}
                    </label>
                    <input
                        id='password'
                        type={'password'}
                        {...register('password')}
                    />
                </div>
                <a
                    href='/sso/forgotpassword'
                    className={styles.forgot_password}
                    onClick={(e) => {
                        if (
                            e.ctrlKey ||
                            e.metaKey ||
                            e.shiftKey ||
                            e.altKey ||
                            e.button !== 0
                        ) {
                            return;
                        }

                        const href = e.currentTarget.href;

                        if (!href || pathname === href) {
                            return;
                        }

                        e.preventDefault();

                        navigateWithParams(href);
                    }}
                >
                    Esqueci minha senha
                </a>

                <div
                    className='flex_container'
                    style={{ width: '100%', gap: '1vh' }}
                >
                    <button className='simple_button' disabled={loading}>
                        Entrar
                    </button>

                    <Link prefetch={false} href={'/sso/register'} style={{ width: '100%' }}>
                        <button className='simple_button' type='button'>
                            Criar conta
                        </button>
                    </Link>
                </div>

                <div
                    className={`${styles.third_party_login} flex_container column`}
                >
                    <p>Ou faça login com:</p>

                    <div
                        className='flex_container'
                        style={{ width: '100%', gap: '1vh', marginTop: '1vh' }}
                    >
                        <button
                            className='flex_container evenly'
                            type='button'
                            onClick={async (e) => {
                                const button = e.currentTarget;

                                const login = await googleLogin();

                                fireBaseLogin({
                                    login: (login as any)._tokenResponse
                                        .idToken,
                                    button,
                                });
                            }}
                        >
                            <img
                                src={'/images/icons/google_logo.png'}
                                width={16}
                                height={16}
                                alt='Logo do Google'
                            />
                            <p>Google</p>
                        </button>
                    </div>
                </div>
            </form>

            {(fgPassword ?? false) && (
                <ForgotPasswordModal navigateWithParams={navigateWithParams} />
            )}
        </>
    );
}
