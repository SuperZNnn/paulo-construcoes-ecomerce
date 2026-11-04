'use client';

import { FinishRegister, CancelRegister } from '@/actions/auth';
import { gender } from '@/generated/prisma/enums';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { yupResolver } from '@hookform/resolvers/yup';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import styles from '../login/sso.module.css';
import { useForm } from 'react-hook-form';
import * as Yup from 'yup';
import { isValidCpf } from '@/utils/validators';
import { useRouter } from 'nextjs-toploader/app';
import { safeRedirect } from '@/utils/security';

export function FinishForm() {
    const schema = Yup.object({
        bday: Yup.string()
            .required('Obrigatório')
            .matches(
                /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[0-2])\/\d{4}$/,
                'DD/MM/AAAA',
            ),
        gender: Yup.string()
            .required('Selecione uma opção')
            .notOneOf(['-1'], 'Selecione uma opção'),
        cpf: Yup.string()
            .required('Obrigatório')
            .matches(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/, 'CPF inválido')
            .test(
                'valid-cpf',
                'CPF inválido',
                (value) => !!value && isValidCpf(value),
            ),
    });

    const {
        register,
        setError,
        handleSubmit,
        setValue,
        setFocus,
        formState: { errors },
    } = useForm({
        resolver: yupResolver(schema),
    });

    const { addToast, setDone } = useToasts();
    const router = useRouter();
    const searchParams = useSearchParams();

    // SEGURANÇA: só aceita redirecionar para caminhos internos (open redirect).
    const rawRedirect = searchParams.get('redirect');
    const redirect = rawRedirect ? safeRedirect(rawRedirect) : null;

    const [loading, setLoading] = useState<boolean>(false);

    const onSubmit = async (data: {
        bday: string;
        gender: string;
        cpf: string;
    }) => {
        const toast = addToast({ text: 'Carregando dados', type: 'loading' });
        setLoading(true);

        const response = await FinishRegister({
            bday: data.bday,
            gender: data.gender as gender,
            cpf: data.cpf,
        });

        if (response.success) {
            addToast({ text: 'Usuário registrado!', type: 'success' });

            if (redirect) {
                router.push(redirect);
                return;
            }

            router.push('/');
        } else if (response.status === 400) {
            addToast({ text: 'Data inválida', type: 'err' });
            setFocus('bday');

            if (response.data.code === 'NOT_ALLOWED_AGE')
                setError('bday', { type: 'custom', message: 'Muito jovem :)' });
        } else if ([401, 404].includes(response.status)) {
            await CancelRegister({ onlySession: true });
            router.push('/sso/register');
        } else if (response.status === 500) {
            addToast({ text: 'Erro interno, tente novamente', type: 'err' });
        }

        setLoading(false);
        setDone(toast!);
    };

    const handleBdayChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 8) {
            value = value.slice(0, 8);
        }

        if (value.length > 4) {
            value = value.replace(/^(\d{2})(\d{2})(\d{0,4})/, '$1/$2/$3');
        } else if (value.length > 2) {
            value = value.replace(/^(\d{2})(\d{0,2})/, '$1/$2');
        }

        setValue('bday', value, { shouldValidate: true });
    };

    const handleCpfChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 11) {
            value = value.slice(0, 11);
        }

        if (value.length > 9) {
            value = value.replace(
                /^(\d{3})(\d{3})(\d{3})(\d{0,2})/,
                '$1.$2.$3-$4',
            );
        } else if (value.length > 6) {
            value = value.replace(/^(\d{3})(\d{3})(\d{0,3})/, '$1.$2.$3');
        } else if (value.length > 3) {
            value = value.replace(/^(\d{3})(\d{0,3})/, '$1.$2');
        }

        setValue('cpf', value, { shouldValidate: true });
    };

    return (
        <form
            className={`${styles.form} flex_container column`}
            style={{ padding: '1vh' }}
            onSubmit={handleSubmit(onSubmit)}
        >
            <h2>FINALIZE SEU REGISTRO</h2>

            <div className='input_group _100'>
                <label htmlFor='cpf'>
                    CPF{' '}
                    {errors.cpf?.message && <span>{errors.cpf.message}</span>}
                </label>
                <input
                    id='cpf'
                    {...register('cpf', {
                        onChange: handleCpfChange,
                    })}
                />
            </div>
            <div className='input_group _100'>
                <label htmlFor='bday'>
                    Dia de nascimento{' '}
                    {errors.bday?.message && <span>{errors.bday.message}</span>}
                </label>
                <input
                    id='bday'
                    {...register('bday', {
                        onChange: handleBdayChange,
                    })}
                />
            </div>
            <div className='input_group _100'>
                <label htmlFor='gender'>
                    Gênero{' '}
                    {errors.gender?.message && (
                        <span>{errors.gender.message}</span>
                    )}
                </label>
                <select id='gender' defaultValue={'-1'} {...register('gender')}>
                    <option value={'-1'} disabled>
                        Selecione
                    </option>
                    <option value={'male'}>Masculino</option>
                    <option value={'female'}>Feminino</option>
                    <option value={'none'}>Prefiro não informar</option>
                </select>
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
                    Finalizar Registro
                </button>

                <button
                    type='button'
                    className='simple_button'
                    onClick={async () => {
                        await CancelRegister({});
                        router.push('/sso/register');
                    }}
                >
                    Cancelar
                </button>
            </div>
        </form>
    );
}
