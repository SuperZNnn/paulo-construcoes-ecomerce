'use client';

import { useState } from 'react';
import { processPaymentAction } from '@/actions/pagarme';

export default function CheckoutPage() {
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<{
        success?: boolean;
        message?: string;
    } | null>(null);

    const [formData, setFormData] = useState({
        name: 'Rafael Soares',
        email: 'rafael@exemplo.com',
        cpf: '12345678900',
        phoneArea: '11',
        phoneNumber: '999999999',
        cardNumber: '',
        cardHolderName: '',
        cardExpMonth: '',
        cardExpYear: '',
        cardCvv: '',
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setResult(null);

        try {
            // Executa a Server Action enviando o payload diretamente
            const response = await processPaymentAction({
                cartId: 'aaaaaaa',
                card: {
                    number: formData.cardNumber,
                    holderName: formData.cardHolderName,
                    expMonth: formData.cardExpMonth,
                    expYear: formData.cardExpYear,
                    cvv: formData.cardCvv,
                },
                customer: {
                    name: formData.name,
                    email: formData.email,
                    cpf: formData.cpf,
                    phoneArea: formData.phoneArea,
                    phoneNumber: formData.phoneNumber,
                },
            });

            if (response.success) {
                setResult({
                    success: true,
                    message: `Pagamento APROVADO! ID do Pedido: ${response.data?.orderId}`,
                });
            } else {
                setResult({
                    success: false,
                    message: response.error,
                });
            }
        } catch (err: any) {
            console.error(err);
            setResult({
                success: false,
                message: 'Erro inesperado ao processar pagamento.',
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <main
            style={{
                maxWidth: '440px',
                margin: '40px auto',
                padding: '24px',
                fontFamily: 'sans-serif',
            }}
        >
            <h2>Checkout R$ 50,00</h2>

            {result && (
                <div
                    style={{
                        padding: '12px',
                        marginBottom: '16px',
                        borderRadius: '6px',
                        backgroundColor: result.success ? '#e6fffa' : '#ffebe9',
                        color: result.success ? '#234e52' : '#9b2c2c',
                        border: `1px solid ${result.success ? '#b2f5ea' : '#ffc9c9'}`,
                    }}
                >
                    {result.message}
                </div>
            )}

            <form
                onSubmit={handleSubmit}
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                }}
            >
                <h3>Cliente</h3>
                <input
                    type='text'
                    placeholder='Nome completo'
                    value={formData.name}
                    onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                    }
                    required
                />
                <input
                    type='email'
                    placeholder='E-mail'
                    value={formData.email}
                    onChange={(e) =>
                        setFormData({ ...formData, email: e.target.value })
                    }
                    required
                />
                <input
                    type='text'
                    placeholder='CPF'
                    value={formData.cpf}
                    onChange={(e) =>
                        setFormData({ ...formData, cpf: e.target.value })
                    }
                    required
                />

                <h3>Cartão de Crédito</h3>
                <input
                    type='text'
                    placeholder='Número do Cartão (ex: 4111111111111111)'
                    value={formData.cardNumber}
                    onChange={(e) =>
                        setFormData({ ...formData, cardNumber: e.target.value })
                    }
                    required
                />
                <input
                    type='text'
                    placeholder='Nome Impresso no Cartão'
                    value={formData.cardHolderName}
                    onChange={(e) =>
                        setFormData({
                            ...formData,
                            cardHolderName: e.target.value,
                        })
                    }
                    required
                />
                <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                        type='text'
                        placeholder='MM'
                        style={{ width: '33%' }}
                        value={formData.cardExpMonth}
                        onChange={(e) =>
                            setFormData({
                                ...formData,
                                cardExpMonth: e.target.value,
                            })
                        }
                        required
                    />
                    <input
                        type='text'
                        placeholder='AAAA (ex: 2030)'
                        style={{ width: '33%' }}
                        value={formData.cardExpYear}
                        onChange={(e) =>
                            setFormData({
                                ...formData,
                                cardExpYear: e.target.value,
                            })
                        }
                        required
                    />
                    <input
                        type='text'
                        placeholder='CVV'
                        style={{ width: '33%' }}
                        value={formData.cardCvv}
                        onChange={(e) =>
                            setFormData({
                                ...formData,
                                cardCvv: e.target.value,
                            })
                        }
                        required
                    />
                </div>

                <button
                    type='submit'
                    disabled={loading}
                    style={{
                        marginTop: '16px',
                        padding: '12px',
                        backgroundColor: loading ? '#ccc' : '#000',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: loading ? 'not-allowed' : 'pointer',
                        fontWeight: 'bold',
                    }}
                >
                    {loading ? 'Processando...' : 'Pagar R$ 50,00'}
                </button>
            </form>
        </main>
    );
}
