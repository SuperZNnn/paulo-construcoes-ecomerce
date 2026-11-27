'use client';

import ModalContainer from '@/components/ModalContainer/ModalContainer';
import {
    ChangeEvent,
    Dispatch,
    ReactNode,
    SetStateAction,
    useMemo,
    useState,
} from 'react';
import styles from '@/app/sso/login/sso.module.css';
import payStyles from './paymethods.module.css';
import Image from 'next/image';
import * as Yup from 'yup';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { isValidCpf } from '@/utils/validators';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import {
    PaymentPayload,
    processCardPaymentAction,
    processPixPaymentAction,
} from '@/actions/pagarme';
import { JsonValue } from '@prisma/client/runtime/client';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { useRouter } from 'nextjs-toploader/app';

type PayMethod = 'card_credit' | 'card_debit' | 'pix';

const CARD_ICON = (
    <svg viewBox='0 0 24 24' width='26' height='26' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
        <rect x='2' y='5' width='20' height='14' rx='2' />
        <path d='M2 10h20' />
        <path d='M6 15h4' />
    </svg>
);

const PAY_METHODS: { value: PayMethod; label: string; icon: ReactNode }[] = [
    { value: 'card_credit', label: 'Crédito', icon: CARD_ICON },
    { value: 'card_debit', label: 'Débito', icon: CARD_ICON },
    {
        value: 'pix',
        label: 'Pix',
        icon: (
            <svg viewBox='0 0 24 24' width='26' height='26' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
                <path d='M12 2.5l4.2 4.2-4.2 4.2-4.2-4.2z' />
                <path d='M17.3 7.8l4.2 4.2-4.2 4.2-4.2-4.2z' />
                <path d='M6.7 7.8l4.2 4.2-4.2 4.2L2.5 12z' />
                <path d='M12 13.1l4.2 4.2-4.2 4.2-4.2-4.2z' />
            </svg>
        ),
    },
];

// SEGURANÇA (PCI-DSS): gera o token do cartão direto no Pagar.me, pelo
// navegador, usando a chave PÚBLICA. Assim o número e o CVV nunca passam pelo
// nosso servidor — só o token ("token_...") é enviado para a server action.
// Obs.: o domínio da loja precisa estar cadastrado no painel do Pagar.me.
async function tokenizeCard(card: {
    number: string;
    holderName: string;
    expMonth: string;
    expYear: string;
    cvv: string;
}): Promise<{ token?: string; error?: string }> {
    const publicKey = process.env.NEXT_PUBLIC_PAGARME_PUBLIC_KEY;
    if (!publicKey) return { error: 'Pagamento indisponível no momento.' };

    try {
        const response = await fetch(
            `https://api.pagar.me/core/v5/tokens?appId=${encodeURIComponent(publicKey)}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'card',
                    card: {
                        number: card.number.replace(/\D/g, ''),
                        holder_name: card.holderName.toUpperCase().trim(),
                        exp_month: parseInt(card.expMonth, 10),
                        exp_year: parseInt(
                            card.expYear.length === 2
                                ? `20${card.expYear}`
                                : card.expYear,
                            10,
                        ),
                        cvv: card.cvv.replace(/\D/g, ''),
                    },
                }),
            },
        );
        const data = await response.json();
        if (!response.ok || !data?.id)
            return {
                error:
                    data?.errors?.[0]?.message ||
                    data?.message ||
                    'Cartão inválido.',
            };

        return { token: data.id };
    } catch {
        return { error: 'Falha ao validar o cartão.' };
    }
}

/** Campo do endereço de cobrança (label + erro), no padrão do formulário. */
function BillingField({
    id,
    label,
    error,
    className,
    style,
    children,
}: {
    id: string;
    label: string;
    error?: unknown;
    className?: string;
    style?: React.CSSProperties;
    children: React.ReactNode;
}) {
    return (
        <div className={`input_group ${className ?? ''}`} style={style}>
            <label htmlFor={id}>
                {label} {error ? <span>{String(error)}</span> : null}
            </label>
            {children}
        </div>
    );
}

// Função para calcular o limite de parcelas baseado no preço do item/subcard
function calculateMaxInstallments(amount: number): number {
    if (amount <= 49) return 1;
    if (amount <= 99) return 2;
    if (amount <= 199) return 3;
    if (amount <= 249) return 4;
    if (amount <= 299) return 5;
    if (amount <= 349) return 6;
    if (amount <= 399) return 7;
    if (amount <= 449) return 8;
    if (amount <= 499) return 9;
    return 10; // 500 ou mais
}

export default function PaymentModal({
    setShow,
    userData,
    userPhone,
    subtotal,
    subcard,
    cartJwt,
    orderKey,
    address,
    shipping,
}: {
    setShow: Dispatch<SetStateAction<boolean>>;
    userData: { email: string; fullname: string; cpf: string } | undefined;
    userPhone?: string;
    subtotal: number;
    subcard: number;
    cartJwt: string;
    /** Chave do pedido (cancelKey): exigida pelo servidor para cobrar. */
    orderKey: string;
    address: JsonValue;
    shipping: number;
}) {
    const [paymentMethod, setPaymentMethod] = useState<
        'card_credit' | 'card_debit' | 'pix'
    >('card_credit');
    const [installments, setInstallments] = useState<number>(1);
    const [loading, setLoading] = useState<boolean>(false);
    const [pixData, setPixData] = useState<{
        qrCode: string;
        qrCodeUrl: string;
        expiresAt: string;
    } | null>(null);

    const maxInstallments = useMemo(() => {
        return calculateMaxInstallments(subcard);
    }, [subcard]);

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

            ...((paymentMethod === 'card_credit' ||
                paymentMethod === 'card_debit') && {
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

                // Endereço da fatura do cartão (só para a Pagar.me).
                billingZip: Yup.string()
                    .required('Obrigatório')
                    .matches(/^\d{5}-\d{3}$/, 'CEP inválido'),
                billingStreet: Yup.string()
                    .min(2, 'Muito curto')
                    .required('Obrigatório'),
                billingNumber: Yup.string()
                    .max(10, 'Muito longo')
                    .required('Obrigatório'),
                billingComplement: Yup.string().max(60, 'Muito longo'),
                billingNeighborhood: Yup.string()
                    .min(2, 'Muito curto')
                    .required('Obrigatório'),
                billingCity: Yup.string()
                    .min(2, 'Muito curto')
                    .required('Obrigatório'),
                billingState: Yup.string()
                    .required('Obrigatório')
                    .matches(/^[A-Za-z]{2}$/, 'UF inválida'),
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
            phone: userPhone || '',
        },
    });

    const { addToast, setDone } = useToasts();
    const router = useRouter();

    const handleCpfChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 11) value = value.slice(0, 11);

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

        if (value.length > 11) value = value.slice(0, 11);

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

        if (value.length > 16) value = value.slice(0, 16);

        value = value.replace(/(\d{4})(?=\d)/g, '$1 ');

        //@ts-ignore
        setValue('cardNumber', value, { shouldValidate: true });
    };

    const handleCardExpiryChange = (
        event: React.ChangeEvent<HTMLInputElement>,
    ) => {
        let value = event.target.value.replace(/\D/g, '');

        if (value.length > 4) value = value.slice(0, 4);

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

        if (value.length > 4) value = value.slice(0, 4);

        //@ts-ignore
        setValue('cardCvv', value, { shouldValidate: true });
    };

    const [cepLoading, setCepLoading] = useState(false);

    /** Máscara 00000-000 e, com o CEP completo, preenche pelo ViaCEP. */
    const handleBillingZipChange = async (
        event: React.ChangeEvent<HTMLInputElement>,
    ) => {
        let value = event.target.value.replace(/\D/g, '').slice(0, 8);
        const digits = value;
        if (value.length > 5) value = value.replace(/^(\d{5})(\d{0,3})/, '$1-$2');

        //@ts-ignore
        setValue('billingZip', value, { shouldValidate: true });

        if (digits.length !== 8) return;

        setCepLoading(true);
        try {
            const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
            const cep = await res.json();
            if (!cep?.erro) {
                const fill = (field: string, v?: string) => {
                    //@ts-ignore
                    if (v) setValue(field, v, { shouldValidate: true });
                };
                fill('billingStreet', cep.logradouro);
                fill('billingNeighborhood', cep.bairro);
                fill('billingCity', cep.localidade);
                fill('billingState', cep.uf);
            }
        } catch {
            // ViaCEP fora do ar: o cliente preenche à mão.
        } finally {
            setCepLoading(false);
        }
    };

    const onSubmit = async (data: any, handleClose: () => void) => {
        if (loading) return;

        const cleanPhone = data.phone.replace(/\D/g, '');
        const phoneArea = cleanPhone.slice(0, 2);
        const phoneNumber = cleanPhone.slice(2);

        const customerPayload = {
            formatedPhone: data.phone,
            name: data.fullname,
            email: data.email,
            cpf: data.cpf.replace(/\D/g, ''),
            phoneArea,
            phoneNumber,
        };

        const toast = addToast({
            text: 'Processando pagamento...',
            type: 'loading',
        });
        setLoading(true);

        if (paymentMethod === 'pix') {
            const response = await processPixPaymentAction({
                cartjwt: cartJwt,
                orderKey,
                customer: customerPayload,
            });

            setDone(toast!);
            setLoading(false);

            if (
                response.success &&
                response.data &&
                'qrCode' in response.data
            ) {
                setPixData({
                    qrCode: response.data.qrCode,
                    qrCodeUrl: response.data.qrCodeUrl,
                    expiresAt: response.data.expiresAt,
                });
                addToast({
                    text: 'QR Code Pix gerado com sucesso!',
                    type: 'success',
                });
            } else {
                addToast({
                    text: response.error || 'Erro ao gerar o Pix!',
                    type: 'err',
                });
            }
        } else {
            const [expMonth, expYear] = data.cardExpiry.split('/');

            // Tokeniza o cartão antes: os dados brutos não vão para o servidor da loja.
            const tokenized = await tokenizeCard({
                number: data.cardNumber,
                holderName: data.cardName,
                expMonth,
                expYear,
                cvv: data.cardCvv,
            });
            if (!tokenized.token) {
                setDone(toast!);
                setLoading(false);
                addToast({
                    text: tokenized.error || 'Cartão inválido!',
                    type: 'err',
                });
                return;
            }

            const paymentPayload: PaymentPayload = {
                cartjwt: cartJwt,
                orderKey,
                customer: customerPayload,
                address,
                paymentType:
                    paymentMethod === 'card_debit'
                        ? 'debit_card'
                        : 'credit_card',
                installments:
                    paymentMethod === 'card_credit' ? installments : 1,
                cardToken: tokenized.token,
                // Só para a Pagar.me validar o cartão; não é salvo.
                billingAddress: {
                    zipCode: data.billingZip,
                    street: data.billingStreet,
                    number: data.billingNumber,
                    complement: data.billingComplement || undefined,
                    neighborhood: data.billingNeighborhood,
                    city: data.billingCity,
                    state: String(data.billingState).toUpperCase(),
                },
            };

            const response = await processCardPaymentAction(paymentPayload);

            setDone(toast!);
            setLoading(false);

            if (response.success) {
                addToast({
                    text: 'Pedido enviado! Verifique seu E-mail',
                    type: 'success',
                });
                handleClose();
            } else {
                addToast({
                    text: response.error || 'Erro ao processar pagamento!',
                    type: 'err',
                });
            }
        }
    };

    const currentTotal =
        (paymentMethod === 'pix' ? subtotal : subcard) + shipping;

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
                        <img
                            src={'/images/logo.png'}
                            width={48}
                            height={48}
                            alt='Logo da loja Paulo Construções'
                        />

                        <h2>
                            FINALIZE A COMPRA
                            <br />
                            {formatCurrencyWithLeadingZero(currentTotal)}
                        </h2>
                    </header>

                    {pixData ? (
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                            }}
                        >
                            <h3 style={{ fontFamily: 'var(--font-sansation)' }}>
                                Pagamento via Pix Criado!
                            </h3>
                            <p style={{ fontFamily: 'var(--font-inter)' }}>
                                Escaneie o QR Code abaixo para pagar:
                            </p>
                            <img
                                src={pixData.qrCodeUrl}
                                alt='QR Code Pix'
                                style={{
                                    margin: '15px auto',
                                    maxWidth: '200px',
                                    display: 'block',
                                }}
                            />
                            <p style={{ fontFamily: 'var(--font-inter)' }}>
                                Ou copie o código Pix abaixo:
                            </p>
                            <input
                                type='text'
                                readOnly
                                value={pixData.qrCode}
                                onClick={(e) => {
                                    (e.target as HTMLInputElement).select();
                                    navigator.clipboard.writeText(
                                        pixData.qrCode,
                                    );
                                    addToast({
                                        text: 'Código Pix copiado!',
                                        type: 'success',
                                    });
                                }}
                                className='simple_input'
                                style={{
                                    width: '100%',
                                    textAlign: 'center',
                                    marginTop: '1vh',
                                    marginBottom: '1vh',
                                }}
                            />
                            <div
                                className='flex_container column'
                                style={{ alignItems: 'end' }}
                            >
                                <button
                                    onClick={() => {
                                        handleClose();
                                    }}
                                    className='simple_button flex_container'
                                    style={{ height: '3vh', width: '20vh' }}
                                >
                                    Fechar
                                </button>
                            </div>
                        </form>
                    ) : (
                        <form
                            onSubmit={handleSubmit((data) =>
                                onSubmit(data, handleClose),
                            )}
                        >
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
                                <input
                                    id='fullname'
                                    {...register('fullname')}
                                />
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

                            <div
                                className={payStyles.pay_options}
                                role='radiogroup'
                                aria-label='Método de pagamento'
                            >
                                <p className={payStyles.pay_hint}>
                                    Escolha como você quer pagar
                                </p>
                                <div className={payStyles.pay_choices}>
                                    {PAY_METHODS.map((method) => {
                                        const active =
                                            paymentMethod === method.value;
                                        const total =
                                            (method.value === 'pix'
                                                ? subtotal
                                                : subcard) + shipping;
                                        return (
                                            <button
                                                key={method.value}
                                                type='button'
                                                role='radio'
                                                aria-checked={active}
                                                className={
                                                    active
                                                        ? payStyles.active
                                                        : ''
                                                }
                                                onClick={() =>
                                                    setPaymentMethod(
                                                        method.value,
                                                    )
                                                }
                                            >
                                                {method.value === 'pix' &&
                                                    subtotal < subcard && (
                                                        <span
                                                            className={
                                                                payStyles.pay_badge
                                                            }
                                                        >
                                                            Menor preço
                                                        </span>
                                                    )}
                                                <span
                                                    className={
                                                        payStyles.pay_icon
                                                    }
                                                    aria-hidden='true'
                                                >
                                                    {method.icon}
                                                </span>
                                                <span
                                                    className={
                                                        payStyles.pay_text
                                                    }
                                                >
                                                    <strong>
                                                        {method.label}
                                                    </strong>
                                                    <span>
                                                        {method.value ===
                                                        'card_credit'
                                                            ? `até ${maxInstallments}x · ${formatCurrencyWithLeadingZero(total)}`
                                                            : formatCurrencyWithLeadingZero(
                                                                  total,
                                                              )}
                                                    </span>
                                                </span>
                                                <span
                                                    className={
                                                        payStyles.pay_check
                                                    }
                                                    aria-hidden='true'
                                                >
                                                    <svg viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' strokeWidth='3.5' strokeLinecap='round' strokeLinejoin='round'>
                                                        <path d='M5 12l5 5L20 7' />
                                                    </svg>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div
                                className='flex_container clear'
                                style={{ gap: '1vh' }}
                            >
                                {paymentMethod === 'card_credit' && (
                                    <div
                                        className='input_group _100'
                                        style={{ marginTop: '1vh' }}
                                    >
                                        <label htmlFor='installmentsSelect'>
                                            Parcelamento
                                        </label>
                                        <select
                                            id='installmentsSelect'
                                            value={installments}
                                            onChange={(
                                                e: ChangeEvent<HTMLSelectElement>,
                                            ) => {
                                                setInstallments(
                                                    Number(e.target.value),
                                                );
                                            }}
                                        >
                                            {Array.from(
                                                { length: maxInstallments },
                                                (_, i) => i + 1,
                                            ).map((num) => {
                                                const installmentValue =
                                                    currentTotal / num;
                                                return (
                                                    <option
                                                        key={num}
                                                        value={num}
                                                    >
                                                        {num}x de{' '}
                                                        {formatCurrencyWithLeadingZero(
                                                            installmentValue,
                                                        )}{' '}
                                                        {num === 1
                                                            ? '(à vista)'
                                                            : ''}
                                                    </option>
                                                );
                                            })}
                                        </select>
                                    </div>
                                )}
                            </div>

                            {(paymentMethod === 'card_credit' ||
                                paymentMethod === 'card_debit') && (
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
                                                            errors.cardName
                                                                .message,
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
                                                            errors.cardCvv
                                                                .message,
                                                        )}
                                                    </span>
                                                )}
                                            </label>
                                            <input
                                                id='cardCvv'
                                                placeholder='123'
                                                {...register('cardCvv', {
                                                    onChange:
                                                        handleCardCvvChange,
                                                })}
                                            />
                                        </div>
                                    </div>

                                    {/* Endereço da FATURA do cartão: só vai
                                        para a Pagar.me (antifraude). Não é
                                        salvo e não muda o local de entrega. */}
                                    <h4
                                        style={{
                                            fontFamily: 'var(--font-sansation)',
                                            marginTop: '1vh',
                                        }}
                                    >
                                        Endereço de cobrança do cartão
                                    </h4>
                                    <p
                                        style={{
                                            fontFamily: 'var(--font-inter)',
                                            fontSize: '.75rem',
                                            opacity: 0.8,
                                        }}
                                    >
                                        O endereço da fatura do cartão. Usado
                                        só para validar o pagamento — não muda o
                                        local de entrega.
                                    </p>

                                    <div
                                        className='flex_container'
                                        style={{ padding: 0, gap: '1vh' }}
                                    >
                                        <BillingField
                                            id='billingZip'
                                            label={
                                                cepLoading
                                                    ? 'CEP (buscando...)'
                                                    : 'CEP'
                                            }
                                            error={errors.billingZip?.message}
                                            className='_50'
                                        >
                                            <input
                                                id='billingZip'
                                                placeholder='00000-000'
                                                inputMode='numeric'
                                                autoComplete='billing postal-code'
                                                {...register('billingZip', {
                                                    onChange:
                                                        handleBillingZipChange,
                                                })}
                                            />
                                        </BillingField>
                                        <BillingField
                                            id='billingState'
                                            label='Estado (UF)'
                                            error={errors.billingState?.message}
                                            className='_50'
                                        >
                                            <input
                                                id='billingState'
                                                placeholder='PE'
                                                maxLength={2}
                                                autoComplete='billing address-level1'
                                                style={{
                                                    textTransform: 'uppercase',
                                                }}
                                                {...register('billingState')}
                                            />
                                        </BillingField>
                                    </div>

                                    <div
                                        className='flex_container'
                                        style={{ padding: 0, gap: '1vh' }}
                                    >
                                        <BillingField
                                            id='billingStreet'
                                            label='Rua'
                                            error={errors.billingStreet?.message}
                                            style={{ width: '70%' }}
                                        >
                                            <input
                                                id='billingStreet'
                                                autoComplete='billing address-line1'
                                                {...register('billingStreet')}
                                            />
                                        </BillingField>
                                        <BillingField
                                            id='billingNumber'
                                            label='Número'
                                            error={errors.billingNumber?.message}
                                            style={{ width: '30%' }}
                                        >
                                            <input
                                                id='billingNumber'
                                                {...register('billingNumber')}
                                            />
                                        </BillingField>
                                    </div>

                                    <div
                                        className='flex_container'
                                        style={{ padding: 0, gap: '1vh' }}
                                    >
                                        <BillingField
                                            id='billingNeighborhood'
                                            label='Bairro'
                                            error={
                                                errors.billingNeighborhood
                                                    ?.message
                                            }
                                            className='_50'
                                        >
                                            <input
                                                id='billingNeighborhood'
                                                {...register(
                                                    'billingNeighborhood',
                                                )}
                                            />
                                        </BillingField>
                                        <BillingField
                                            id='billingCity'
                                            label='Cidade'
                                            error={errors.billingCity?.message}
                                            className='_50'
                                        >
                                            <input
                                                id='billingCity'
                                                autoComplete='billing address-level2'
                                                {...register('billingCity')}
                                            />
                                        </BillingField>
                                    </div>

                                    <BillingField
                                        id='billingComplement'
                                        label='Complemento (opcional)'
                                        error={
                                            errors.billingComplement?.message
                                        }
                                        className='_100'
                                    >
                                        <input
                                            id='billingComplement'
                                            {...register('billingComplement')}
                                        />
                                    </BillingField>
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
                    )}
                </article>
            )}
        </ModalContainer>
    );
}
