'use client';

import ModalContainer from '@/components/ModalContainer/ModalContainer';
import {
    ChangeEvent,
    Dispatch,
    SetStateAction,
    useMemo,
    useState,
} from 'react';
import styles from '@/app/sso/login/sso.module.css';
import Image from 'next/image';
import * as Yup from 'yup';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { isValidCpf } from '@/utils/validators';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import {
    CustomerPayload,
    PaymentPayload,
    processCardPaymentAction,
} from '@/actions/pagarme';
import { JsonValue } from '@prisma/client/runtime/client';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { useRouter } from 'nextjs-toploader/app';

export default function PaymentModal({
    setShow,
    userData,
    subtotal,
    subcard,
    cartJwt,
    address,
}: {
    setShow: Dispatch<SetStateAction<boolean>>;
    userData: { email: string; fullname: string; cpf: string } | undefined;
    subtotal: number;
    subcard: number;
    cartJwt: string;
    address: JsonValue;
}) {
    const [paymentMethod, setPaymentMethod] = useState<'card' | 'pix'>('card');
    const [loading, setLoading] = useState<boolean>(false);

    const schema = useMemo(() => {
        return Yup.object({
            fullname: Yup.string()
                .min(3, 'Muito curto')
                .required('Obrigatório'),
            email: Yup.string().email('Inválido').required('Obrigatório'),
            cpf: Yup.string()
                .required('Obrigatório')
                .matches(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/, 'CPF inválido')
                .test(
                    'valid-cpf',
                    'CPF inválido',
                    (value) => !!value && isValidCpf(value),
                ),
            phone: Yup.string()
                .required('Obrigatório')
                .matches(/^\(\d{2}\) \d{4,5}-\d{4}$/, 'Telefone inválido'),

            ...(paymentMethod === 'card' && {
                cardName: Yup.string()
                    .min(3, 'Muito curto')
                    .required('Obrigatório'),
                cardNumber: Yup.string()
                    .required('Obrigatório')
                    .matches(/^\d{4} \d{4} \d{4} \d{4}$/, 'Número inválido'),
                cardExpiry: Yup.string()
                    .required('Obrigatório')
                    .matches(
                        /^(0[1-9]|1[0-2])\/\d{2}$/,
                        'Validade inválida (MM/AA)',
                    ),
                cardCvv: Yup.string()
                    .required('Obrigatório')
                    .matches(/^\d{3,4}$/, 'CVV inválido'),
            }),
        });
    }, [paymentMethod]);

    const {
        register,
        handleSubmit,
        setValue,
        formState: { errors },
    } = useForm({
        resolver: yupResolver(schema),
        defaultValues: {
            fullname: userData?.fullname || '',
            cpf: userData?.cpf || '',
            email: userData?.email || '',
            phone: '',
        },
    });

    const { addToast, setDone } = useToasts();
    const router = useRouter();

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

        //@ts-ignore
        setValue('cpf', value, { shouldValidate: true });
    };

    const handlePhoneChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 11) {
            value = value.slice(0, 11);
        }

        if (value.length > 10) {
            value = value.replace(/^(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
        } else if (value.length > 6) {
            value = value.replace(/^(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
        } else if (value.length > 2) {
            value = value.replace(/^(\d{2})(\d{0,5})/, '($1) $2');
        } else if (value.length > 0) {
            value = value.replace(/^(\d*)/, '($1');
        }

        //@ts-ignore
        setValue('phone', value, { shouldValidate: true });
    };

    const handleCardNumberChange = (
        event: React.ChangeEvent<HTMLInputElement>,
    ) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 16) {
            value = value.slice(0, 16);
        }

        value = value.replace(/(\d{4})(?=\d)/g, '$1 ');

        //@ts-ignore
        setValue('cardNumber', value, { shouldValidate: true });
    };

    const handleCardExpiryChange = (
        event: React.ChangeEvent<HTMLInputElement>,
    ) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 4) {
            value = value.slice(0, 4);
        }

        if (value.length > 2) {
            value = value.replace(/^(\d{2})(\d{0,2})/, '$1/$2');
        }

        //@ts-ignore
        setValue('cardExpiry', value, { shouldValidate: true });
    };

    const handleCardCvvChange = (
        event: React.ChangeEvent<HTMLInputElement>,
    ) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 4) {
            value = value.slice(0, 4);
        }

        //@ts-ignore
        setValue('cardCvv', value, { shouldValidate: true });
    };

    const onSubmit = async (data: any) => {
        if (loading) return;

        const cleanPhone = data.phone.replace(/\D/g, '');
        const phoneArea = cleanPhone.slice(0, 2);
        const phoneNumber = cleanPhone.slice(2);

        const customerPayload: CustomerPayload = {
            name: data.fullname,
            email: data.email,
            cpf: data.cpf.replace(/\D/g, ''),
            phoneArea,
            phoneNumber,
        };

        // Divide o cardExpiry ("MM/AA") em expMonth e expYear
        const [expMonth, expYear] = data.cardExpiry.split('/');

        const paymentPayload: PaymentPayload = {
            cartjwt: cartJwt,
            customer: customerPayload,
            address,
            card: {
                number: data.cardNumber,
                holderName: data.cardName,
                expMonth,
                expYear,
                cvv: data.cardCvv,
            },
        };

        const toast = addToast({
            text: 'Carregando Credenciais!',
            type: 'loading',
        });
        setLoading(true);

        const response = await processCardPaymentAction(paymentPayload);
        setDone(toast!);
        setLoading(false);

        if (response.success) {
            addToast({
                text: 'Pedido enviado! Verifique seu E-mail',
                type: 'success',
            });

            router.push('/carrinho');
        } else {
            console.log(response);
        }
    };

    return (
        <ModalContainer
            setShow={() => {
                setShow(false);
            }}
            isFlex
        >
            {(handleClose, runAnim) => (
                <article
                    className={`${styles.modal} ${styles.larger} ${runAnim ? 'anim_upOut' : 'anim_upIn'}`}
                >
                    <header className='flex_container between'>
                        <Image
                            src={'/images/logo.png'}
                            width={48}
                            height={48}
                            alt='Logo da loja Paulo Construções'
                        />

                        <h2>
                            FINALIZE A COMPRA
                            <br />
                            {formatCurrencyWithLeadingZero(
                                paymentMethod === 'card' ? subcard : subtotal,
                            )}
                        </h2>
                    </header>

                    <form onSubmit={handleSubmit(onSubmit)}>
                        <h3 style={{ fontFamily: 'var(--font-sansation)' }}>
                            Dados Pessoais:
                        </h3>

                        <div className='input_group _100'>
                            <label htmlFor='fullname'>
                                Nome Completo{' '}
                                {errors.fullname?.message && (
                                    <span>
                                        {String(errors.fullname.message)}
                                    </span>
                                )}
                            </label>
                            <input id='fullname' {...register('fullname')} />
                        </div>

                        <div
                            className='flex_container'
                            style={{ padding: '1vh', gap: '1vh' }}
                        >
                            <div className='input_group _50'>
                                <label htmlFor='email'>
                                    E-mail{' '}
                                    {errors.email?.message && (
                                        <span>
                                            {String(errors.email.message)}
                                        </span>
                                    )}
                                </label>
                                <input id='email' {...register('email')} />
                            </div>
                            <div className='input_group _50'>
                                <label htmlFor='cpf'>
                                    CPF{' '}
                                    {errors.cpf?.message && (
                                        <span>
                                            {String(errors.cpf.message)}
                                        </span>
                                    )}
                                </label>
                                <input
                                    id='cpf'
                                    placeholder='000.000.000-00'
                                    {...register('cpf', {
                                        onChange: handleCpfChange,
                                    })}
                                />
                            </div>
                        </div>

                        <div
                            className='flex_container'
                            style={{ padding: '1vh', gap: '1vh' }}
                        >
                            <div className='input_group _100'>
                                <label htmlFor='phone'>
                                    Telefone (WhatsApp){' '}
                                    {errors.phone?.message && (
                                        <span>
                                            {String(errors.phone.message)}
                                        </span>
                                    )}
                                </label>
                                <input
                                    id='phone'
                                    placeholder='(00) 00000-0000'
                                    {...register('phone', {
                                        onChange: handlePhoneChange,
                                    })}
                                />
                            </div>
                        </div>

                        <h3
                            style={{
                                fontFamily: 'var(--font-sansation)',
                                marginTop: '1vh',
                            }}
                        >
                            Pagamento:
                        </h3>
                        <p
                            style={{
                                fontFamily: 'var(--font-inter)',
                                fontSize: '.85rem',
                            }}
                        >
                            O pagamento do frete é realizado após a confirmação
                            do pedido!
                        </p>

                        <div
                            className='input_group _50'
                            style={{ marginTop: '1vh' }}
                        >
                            <label htmlFor='paymentMethodSelect'>
                                Método de Pagamento
                            </label>
                            <select
                                id='paymentMethodSelect'
                                onChange={(
                                    e: ChangeEvent<HTMLSelectElement>,
                                ) => {
                                    setPaymentMethod(
                                        e.target.value as 'pix' | 'card',
                                    );
                                }}
                            >
                                <option value={'card'}>
                                    Cartão de Crédito
                                </option>
                                <option value={'pix'}>Pix</option>
                            </select>
                        </div>

                        {paymentMethod === 'card' && (
                            <div
                                style={{
                                    marginTop: '1.5vh',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '1vh',
                                }}
                            >
                                <div
                                    className='flex_container'
                                    style={{ padding: 0, gap: '1vh' }}
                                >
                                    <div className='input_group _50'>
                                        <label htmlFor='cardNumber'>
                                            Número do Cartão{' '}
                                            {errors.cardNumber?.message && (
                                                <span>
                                                    {String(
                                                        errors.cardNumber
                                                            .message,
                                                    )}
                                                </span>
                                            )}
                                        </label>
                                        <input
                                            id='cardNumber'
                                            placeholder='0000 0000 0000 0000'
                                            {...register('cardNumber', {
                                                onChange:
                                                    handleCardNumberChange,
                                            })}
                                        />
                                    </div>

                                    <div className='input_group _50'>
                                        <label htmlFor='cardName'>
                                            Nome no Cartão{' '}
                                            {errors.cardName?.message && (
                                                <span>
                                                    {String(
                                                        errors.cardName.message,
                                                    )}
                                                </span>
                                            )}
                                        </label>
                                        <input
                                            id='cardName'
                                            {...register('cardName')}
                                        />
                                    </div>
                                </div>

                                <div
                                    className='flex_container'
                                    style={{ padding: 0, gap: '1vh' }}
                                >
                                    <div className='input_group _50'>
                                        <label htmlFor='cardExpiry'>
                                            Validade (MM/AA){' '}
                                            {errors.cardExpiry?.message && (
                                                <span>
                                                    {String(
                                                        errors.cardExpiry
                                                            .message,
                                                    )}
                                                </span>
                                            )}
                                        </label>
                                        <input
                                            id='cardExpiry'
                                            placeholder='MM/AA'
                                            {...register('cardExpiry', {
                                                onChange:
                                                    handleCardExpiryChange,
                                            })}
                                        />
                                    </div>
                                    <div className='input_group _50'>
                                        <label htmlFor='cardCvv'>
                                            CVV{' '}
                                            {errors.cardCvv?.message && (
                                                <span>
                                                    {String(
                                                        errors.cardCvv.message,
                                                    )}
                                                </span>
                                            )}
                                        </label>
                                        <input
                                            id='cardCvv'
                                            placeholder='123'
                                            {...register('cardCvv', {
                                                onChange: handleCardCvvChange,
                                            })}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        <div
                            className='flex_container clear'
                            style={{ gap: '1vh', marginTop: '2vh' }}
                        >
                            <button
                                type='submit'
                                className='simple_button'
                                disabled={loading}
                            >
                                Finalizar Pedido
                            </button>
                            <button
                                type='button'
                                className='simple_button'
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
