'use server';

export interface CustomerPayload {
    name: string;
    email: string;
    cpf: string;
    phoneArea: string;
    phoneNumber: string;
}

export interface CardPayload {
    number: string;
    holderName: string;
    expMonth: string;
    expYear: string;
    cvv: string;
}

export interface PaymentPayload {
    cartId: string; // 👈 ID do carrinho ou pedido local do seu banco
    card: CardPayload;
    customer: CustomerPayload;
}

export async function processPaymentAction(payload: PaymentPayload) {
    try {
        const { cartId, card, customer } = payload;

        const secretKey = process.env.PAGARME_SECRET_KEY;
        if (!secretKey) {
            return {
                success: false,
                error: 'Chave PAGARME_SECRET_KEY não configurada no .env.local',
            };
        }

        const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;

        const cleanCardNumber = card.number.replace(/\D/g, '');
        const cleanCvv = card.cvv.replace(/\D/g, '');
        const cleanCpf = customer.cpf.replace(/\D/g, '');

        const response = await fetch('https://api.pagar.me/core/v5/orders', {
            method: 'POST',
            headers: {
                Authorization: authHeader,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                code: cartId, // Vincular ID do carrinho como referência oficial do Pagar.me
                items: [
                    {
                        amount: 5000, // R$ 50,00 (ajuste conforme o total real do carrinho)
                        description: `Pedido ${cartId}`,
                        quantity: 1,
                        code: 'PROD-01',
                    },
                ],
                metadata: {
                    cart_id: cartId, // Chave extra de segurança no metadata
                },
                customer: {
                    name: customer.name,
                    email: customer.email,
                    type: 'individual',
                    document: cleanCpf,
                    phones: {
                        mobile_phone: {
                            country_code: '55',
                            area_code:
                                customer.phoneArea.replace(/\D/g, '') || '11',
                            number:
                                customer.phoneNumber.replace(/\D/g, '') ||
                                '999999999',
                        },
                    },
                },
                shipping: {
                    amount: 0,
                    description: 'Entrega Padrão',
                    recipient_name: customer.name,
                    recipient_phone:
                        customer.phoneNumber.replace(/\D/g, '') || '999999999',
                    address: {
                        line_1: 'Rua das Flores, 123',
                        zip_code: '01001000',
                        city: 'São Paulo',
                        state: 'SP',
                        country: 'BR',
                    },
                },
                payments: [
                    {
                        payment_method: 'credit_card',
                        credit_card: {
                            installments: 1,
                            statement_descriptor: 'PAULO CONST',
                            card: {
                                number: cleanCardNumber,
                                holder_name: card.holderName
                                    .toUpperCase()
                                    .trim(),
                                exp_month: parseInt(card.expMonth, 10),
                                exp_year: parseInt(
                                    card.expYear.length === 2
                                        ? `20${card.expYear}`
                                        : card.expYear,
                                    10,
                                ),
                                cvv: cleanCvv,
                                billing_address: {
                                    line_1: 'Rua das Flores, 123',
                                    zip_code: '01001000',
                                    city: 'São Paulo',
                                    state: 'SP',
                                    country: 'BR',
                                },
                            },
                        },
                    },
                ],
            }),
        });

        const data = await response.json();

        if (!response.ok) {
            console.error('Erro de API no Pagar.me:', data);
            return {
                success: false,
                error:
                    data?.errors?.[0]?.message ||
                    data?.message ||
                    'Erro ao processar pagamento.',
            };
        }

        if (data.status !== 'paid') {
            const acquirerMsg =
                data?.charges?.[0]?.last_transaction?.acquirer_message ||
                'Pagamento não aprovado pela operadora.';

            return {
                success: false,
                error: `Pagamento com status '${data.status}'. Motivo: ${acquirerMsg}`,
            };
        }

        return {
            success: true,
            data: {
                orderId: data.id,
                code: data.code,
                status: data.status,
            },
        };
    } catch (error: any) {
        console.error('Erro de conexão na Server Action:', error);
        return {
            success: false,
            error: 'Falha na comunicação com o servidor de pagamentos.',
        };
    }
}
