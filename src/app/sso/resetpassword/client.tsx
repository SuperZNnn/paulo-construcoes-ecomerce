'use client';

import { yupResolver } from '@hookform/resolvers/yup';
import { useForm } from 'react-hook-form';
import * as Yup from 'yup';
import styles from '../login/sso.module.css';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { useRouter } from 'nextjs-toploader/app';
import { useState } from 'react';
import { CancelResetPass, ResetPassword } from '@/actions/resetpassword';

export default function ResetPasswordForm() {
    const schema = Yup.object({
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

    const { addToast, setDone } = useToasts();
    const router = useRouter();

    const [loading, setLoading] = useState<boolean>(false);
    const [seePassword, setSeePassword] = useState<boolean>(false);

    const onSubmit = async (data: { password: string }) => {
        setLoading(true);
        const toast = addToast({ text: 'Carregando Dados!', type: 'loading' });

        const response = await ResetPassword({ password: data.password });

        if (response.success) {
            addToast({ text: 'Senha alterada com sucesso!', type: 'success' });

            router.push('/');
        } else if ([401, 404].includes(response.status)) {
            await CancelResetPass({ onlySession: true });
            router.push('/sso/login');
        } else {
            addToast({ text: 'Erro interno! Tente novamente', type: 'err' });
        }

        setLoading(false);
        setDone(toast!);
    };

    return (
        <form
            className={`${styles.form} flex_container column`}
            style={{ padding: '1vh' }}
            onSubmit={handleSubmit(onSubmit)}
        >
            <h2>REDEFINA SUA SENHA</h2>

            <div className='input_group _100'>
                <label htmlFor='password'>
                    Senha{' '}
                    {errors.password?.message && (
                        <span>{errors.password.message}</span>
                    )}
                </label>
                <input
                    type={seePassword ? 'text' : 'password'}
                    id='password'
                    {...register('password')}
                />
            </div>
            <div className='input_group _100'>
                <label htmlFor='c_password'>
                    Confirme sua senha{' '}
                    {errors.c_password?.message && (
                        <span>{errors.c_password.message}</span>
                    )}
                </label>
                <input
                    type={seePassword ? 'text' : 'password'}
                    id='c_password'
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
                style={{ gap: '1vh', marginTop: '1vh', width: '100%' }}
            >
                <button
                    type='submit'
                    className='simple_button'
                    disabled={loading}
                >
                    Redefinir Senha
                </button>

                <button
                    type='button'
                    className='simple_button'
                    onClick={async () => {
                        await CancelResetPass({});
                        router.push('/sso/register');
                    }}
                >
                    Cancelar
                </button>
            </div>
        </form>
    );
}
