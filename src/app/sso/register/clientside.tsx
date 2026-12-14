'use client';

import { useForm } from 'react-hook-form';
import styles from '../login/sso.module.css';
import * as Yup from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import { useCallback, useState } from 'react';
import Link from 'next/link';
import { RegisterWaitUser } from '@/actions/auth';
import { useSearchParams } from 'next/navigation';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { useRouter } from 'nextjs-toploader/app';

export function RegisterForm() {
    const [seePassword, setSeePassword] = useState<boolean>(false);
    const [loading, setLoading] = useState<boolean>(false);

    const schema = Yup.object({
        name: Yup.string().required('Obrigatório').min(3, 'Muito curto'),

        email: Yup.string().email('E-mail inválido').required('Obrigatório'),
        password: Yup.string()
            .required('Obrigatório')
            .min(8, 'Deve possuir 8 caractéres')
            .matches(/[A-Z]/, 'Deve conter uma letra maiúscula')
            .matches(/[a-z]/, 'Deve conter uma letra minúscula')
            .matches(/[0-9]/, 'Deve conter um número'),
        c_password: Yup.string()
            .required('Obrigatório')
            .oneOf([Yup.ref('password')], 'Os campos não coincidem'),
    });

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm({
        resolver: yupResolver(schema),
    });

    const searchParams = useSearchParams();
    const { addToast, setDone } = useToasts();
    const router = useRouter();

    const onSubmit = useCallback(
        async (data: { name: string; email: string; password: string }) => {
            if (loading) return;

            const { name, email, password } = data;

            const params = searchParams.toString();

            setLoading(true);
            const toast = addToast({
                text: 'Carregando Dados',
                type: 'loading',
            });

            const response = await RegisterWaitUser({
                name,
                email,
                password,
                params: params.toString(),
            });

            if (response.success) {
                addToast({ text: 'E-mail enviado!', type: 'success' });
                router.push('/');
            } else if (response.status === 409) {
                addToast({
                    text: 'E-mail inválido!',
                    type: 'err',
                });
            } else {
                addToast({ text: 'Erro interno', type: 'err' });
            }

            setDone(toast!);

            setLoading(false);
        },
        [],
    );

    return (
        <form
            className={`${styles.form} flex_container column`}
            onSubmit={handleSubmit(onSubmit)}
        >
            <h2>Crie sua conta</h2>

            <div className='input_group _100'>
                <label htmlFor='email'>
                    Nome {errors.name && <span>{errors.name.message}</span>}
                </label>
                <input id='email' {...register('name')} />
            </div>
            <div className='input_group _100'>
                <label htmlFor='email'>
                    E-mail {errors.email && <span>{errors.email.message}</span>}
                </label>
                <input id='email' {...register('email')} />
            </div>
            <div className='input_group _100'>
                <label htmlFor='password'>
                    Senha{' '}
                    {errors.password && <span>{errors.password.message}</span>}
                </label>
                <input
                    id='password'
                    type={seePassword ? 'text' : 'password'}
                    {...register('password')}
                />
            </div>
            <div className='input_group _100'>
                <label htmlFor='password'>
                    Confirme sua senha{' '}
                    {errors.c_password && (
                        <span>{errors.c_password.message}</span>
                    )}
                </label>
                <input
                    id='password'
                    type={seePassword ? 'text' : 'password'}
                    {...register('c_password')}
                />
            </div>
            <div
                className='input_group clear _100'
                style={{ display: 'flex', gap: '.5vh', marginTop: '-2vh' }}
            >
                <input
                    type='checkbox'
                    id='seePassword'
                    checked={seePassword}
                    onChange={(e) => {
                        setSeePassword(e.target.checked);
                    }}
                />
                <label htmlFor='seePassword'>Ver senha</label>
            </div>

            <div
                className='flex_container'
                style={{ width: '100%', gap: '1vh' }}
            >
                <button className='simple_button' disabled={loading}>
                    Criar conta
                </button>
                <Link prefetch={false} href={'/sso/login'} style={{ width: '100%' }}>
                    <button className='simple_button' type='button'>
                        Já possuo conta
                    </button>
                </Link>
            </div>

            <p
                style={{
                    fontSize: '0.75rem',
                    textAlign: 'center',
                    fontFamily: 'var(--font-inter)',
                }}
            >
                Ao criar uma conta, você concorda com nossos{' '}
                <Link prefetch={false}
                    href='/termos'
                    target='_blank'
                    style={{ textDecoration: 'underline' }}
                >
                    Termos de Uso
                </Link>
                .
            </p>
        </form>
    );
}
