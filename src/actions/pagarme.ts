'use server';

import { verifyToken } from '@/lib/tokens';
import { getProductInfo } from './commerce';
import { prisma } from '@/lib/prisma';
import { JsonValue } from '@prisma/client/runtime/client';
import { sendEmail } from '@/lib/mailer';
import { OrderStatus } from '@/utils/emailgenerator';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { getSession } from './auth';
import { SendPendingOrderNot } from './notifications';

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
    cartjwt: string;
    card: CardPayload;
    customer: CustomerPayload;
    address: JsonValue;
}

export async function createOrder({
    cartjwt,
    customer,
    address,
}: {
    cartjwt: string;
    customer: CustomerPayload;
    address: JsonValue;
}) {
    const getCart = await verifyToken({ token: cartjwt });
    if (!getCart.success) {
        return {
            success: false,
            error: 'Carrinho inválido ou expirado.',
            status: 400,
        };
    }

    const cartData = (getCart.data as any).cart as Array<{
        productId: string;
        quantity: number;
        id: string;
    }>;

    if (!cartData || cartData.length === 0) {
        return {
            success: false,
            error: 'O carrinho está vazio.',
            status: 400,
        };
    }

    let totalAmountInCents = 0;
    let totalAmountInCentsCard = 0;
    const orderItemsForPagarme = [];
    const orderItemsForDb = [];
    const purchasedProductIds: string[] = [];

    for (const item of cartData) {
        const productRes = await getProductInfo(item.productId);

        if (!productRes.success || !productRes.data) {
            return {
                success: false,
                error: `Produto não encontrado ou indisponível (ID: ${item.productId}).`,
                status: 409,
            };
        }

        const product = productRes.data;
        const prices = product.prices as { promo: number; price: number };

        const unitPriceInCents = Math.round(prices.price * 100);
        const itemTotal = unitPriceInCents * item.quantity;
        totalAmountInCents += itemTotal;

        const unitPriceInCentsCard = Math.round(prices.promo * 100);
        const itemTotalCard = unitPriceInCentsCard * item.quantity;
        totalAmountInCentsCard += itemTotalCard;

        orderItemsForPagarme.push({
            amount: unitPriceInCents,
            amountCard: totalAmountInCentsCard,
            description: product.productName,
            quantity: item.quantity,
            code: product.code || product.id,
        });

        orderItemsForDb.push({
            productId: product.id,
            quantity: item.quantity,
            unitPrice: prices.price,
        });

        purchasedProductIds.push(item.productId);
    }

    const cleanCpf = customer.cpf.replace(/\D/g, '');

    const dbOrder = await prisma.order.create({
        data: {
            status: 'pending',
            totalAmount: totalAmountInCents / 100,
            totalAmountCard: totalAmountInCentsCard / 100,
            customerName: customer.name,
            customerEmail: customer.email,
            customerCpf: cleanCpf,
            items: orderItemsForDb,
            address: address!,
        },
    });

    await Promise.all([
        SendPendingOrderNot({ orderId: dbOrder.id }),
        sendEmail({
            message: OrderStatus({
                diffMessage:
                    'Seu pedido será confirmado em breve, por enquanto você pode acompanhar as atualizações por aqui: ',
                name: customer.name,
                token: dbOrder.cancelKey,
                id: dbOrder.id,
            }),
            title: 'Pedido criado',
            to: dbOrder.customerEmail,
        })
    ])

    return {
        status: 200,
        success: true,
        data: {
            orderid: dbOrder.id,
        },
    };
}

export async function processCardPaymentAction(payload: PaymentPayload) {
    try {
        const { cartjwt, card, customer } = payload;

        let totalAmountInCents = 0;
        const orderItemsForPagarme = [];
        const orderItemsForDb = [];
        const purchasedProductIds: string[] = [];

        
        const dbOrder = await prisma.order.findUnique({
            where: { id: cartjwt }
        });
        if (!dbOrder) return { success: false, status: 404 }

        const cartData = dbOrder.items as Array<{
            productId: string;
            quantity: number;
            id: string;
        }>;

        for (const item of cartData) {
            const productRes = await getProductInfo(item.productId);

            if (!productRes.success || !productRes.data) {
                return {
                    success: false,
                    error: `Produto não encontrado ou indisponível (ID: ${item.productId}).`,
                };
            }

            const product = productRes.data;
            const prices = product.prices as { promo: number; price: number };

            const unitPriceInCents = Math.round(prices.promo * 100);
            const itemTotal = unitPriceInCents * item.quantity;
            totalAmountInCents += itemTotal;

            orderItemsForPagarme.push({
                amount: unitPriceInCents,
                description: product.productName,
                quantity: item.quantity,
                code: product.code || product.id,
            });

            orderItemsForDb.push({
                productId: product.id,
                quantity: item.quantity,
                unitPrice: prices.promo,
            });

            purchasedProductIds.push(item.productId);
        }

        const cleanCpf = customer.cpf.replace(/\D/g, '');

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

        // Requisição para a API v5 do Pagar.me
        const response = await fetch('https://api.pagar.me/core/v5/orders', {
            method: 'POST',
            headers: {
                Authorization: authHeader,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                code: dbOrder.id,
                items: orderItemsForPagarme,
                metadata: {
                    order_id: dbOrder.id,
                },
                customer: {
                    name: customer.name,
                    email: customer.email,
                    type: 'individual',
                    document: cleanCpf,
                    phones: {
                        mobile_phone: {
                            country_code: '55',
                            area_code: customer.phoneArea.replace(/\D/g, ''),
                            number: customer.phoneNumber.replace(/\D/g, ''),
                        },
                    },
                },
                shipping: {
                    amount: 0,
                    description: 'Entrega Padrão',
                    recipient_name: customer.name,
                    recipient_phone: customer.phoneNumber.replace(/\D/g, ''),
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

        const remainingCartItems = cartData.filter(
            (item) => !purchasedProductIds.includes(item.productId),
        );

        const jwtSecret = process.env.JWT_SECRET;
        if (jwtSecret) {
            try {
                const session = await getSession();

                if (session && session.success && session.data) {
                    const sessionData = session.data as { email: string };
                    const userEmail = sessionData.email;

                    await prisma.$transaction(async (tx) => {
                        if (remainingCartItems.length === 0) {
                            await tx.clientCart.deleteMany({
                                where: { userEmail },
                            });
                            return;
                        }

                        const updatedProductIds = remainingCartItems.map(
                            (item) => item.productId,
                        );
                        await tx.clientCart.deleteMany({
                            where: {
                                userEmail,
                                productId: { notIn: updatedProductIds },
                            },
                        });

                        for (const item of remainingCartItems) {
                            const existingItem = await tx.clientCart.findFirst({
                                where: {
                                    userEmail,
                                    productId: item.productId,
                                },
                            });

                            if (existingItem) {
                                await tx.clientCart.update({
                                    where: { id: existingItem.id },
                                    data: { quantity: item.quantity },
                                });
                            } else {
                                await tx.clientCart.create({
                                    data: {
                                        productId: item.productId,
                                        quantity: item.quantity,
                                        userEmail,
                                    },
                                });
                            }
                        }
                    });
                } else {
                    const cookieStore = await cookies();

                    if (remainingCartItems.length === 0) {
                        cookieStore.delete('cart');
                    } else {
                        const signedCart = jwt.sign(
                            { cart: remainingCartItems },
                            jwtSecret,
                            {
                                expiresIn: '15m',
                            },
                        );

                        cookieStore.set({
                            name: 'cart',
                            value: signedCart,
                            httpOnly: true,
                            secure: process.env.NODE_ENV === 'production',
                            path: '/',
                            maxAge: 60 * 15,
                        });
                    }
                }
            } catch (cartError) {
                console.error(
                    'Erro ao atualizar o carrinho após o pagamento:',
                    cartError,
                );
            }
        }

        await sendEmail({
            message: OrderStatus({
                diffMessage:
                    'Confirme o Pagamento do seu pedido: ',
                name: payload.customer.name,
                token: dbOrder.cancelKey,
                id: dbOrder.id,
            }),
            title: 'Pagamento pendente',
            to: dbOrder.customerEmail,
        });

        return {
            success: true,
            data: {
                orderId: dbOrder.id,
                gatewayId: data.id,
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
