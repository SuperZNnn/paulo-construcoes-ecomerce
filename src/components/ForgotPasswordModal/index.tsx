'use client';

import Image from 'next/image';
import ModalContainer from '../ModalContainer/ModalContainer';
import styles from '@/app/sso/login/sso.module.css';
import * as Yup from 'yup';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { useSearchParams } from 'next/navigation';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { useState } from 'react';
import { SendResetPassword } from '@/actions/resetpassword';

export default function ForgotPasswordModal({
    navigateWithParams,
}: {
    navigateWithParams: (path: string) => void;
}) {
    const schema = Yup.object({
        email: Yup.string().email('E-mail inválido').required('Obrigatório'),
    });

    const {
        handleSubmit,
        register,
        formState: { errors },
    } = useForm({
        resolver: yupResolver(schema),
    });

    const [loading, setLoading] = useState<boolean>(false);

    const searchParams = useSearchParams();
    const { addToast, setDone } = useToasts();

    const onSubmit = async (data: { email: string }) => {
        const params = searchParams.toString();

        setLoading(true);
        const toast = addToast({ text: 'Carregando dados!', type: 'loading' });

        const res = await SendResetPassword({
            email: data.email,
            params: params.toString(),
        });
        if (res.success) {
            addToast({
                text: 'E-mail enviado, verique sua caixa de entrada!',
                type: 'success',
            });
        } else {
            addToast({ text: 'Erro interno! Tente novamente', type: 'err' });
        }

        setDone(toast!);
        setLoading(false);
    };

    return (
        <ModalContainer
            isFlex
            setShow={() => {
                navigateWithParams('/sso/login');
            }}
        >
            {(handleClose, runAnim) => (
                <article
                    className={`${styles.modal} ${runAnim ? 'anim_upOut' : 'anim_upIn'}`}
                >
                    <header className='flex_container between'>
                        <Image
                            src={'/images/logo.png'}
                            width={48}
                            height={48}
                            alt='Logo da loja Paulo Construções'
                        />

                        <h2>ESQUECI MINHA SENHA</h2>
                    </header>

                    <form onSubmit={handleSubmit(onSubmit)}>
                        <div className='input_group _100'>
                            <label htmlFor='account-email'>
                                Digite seu E-mail{' '}
                                {errors.email?.message && (
                                    <span>{errors.email.message}</span>
                                )}
                            </label>
                            <input id='account-email' {...register('email')} />
                        </div>

                        <div
                            className='flex_container'
                            style={{
                                gap: '1vh',
                                marginTop: '1vh',
                                width: '100%',
                            }}
                        >
                            <button
                                type='submit'
                                className='simple_button'
                                disabled={loading}
                                style={{ width: '100%' }}
                            >
                                Recuperar senha
                            </button>
                            <button
                                type='button'
                                className='simple_button'
                                style={{ width: '100%' }}
                                onClick={() => {
                                    handleClose();
                                }}
                            >
                                Cancelar
                            </button>
                        </div>
                    </form>
                </article>
            )}
        </ModalContainer>
    );
}
