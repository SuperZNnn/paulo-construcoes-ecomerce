import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/mailer';
import { NewOrder, OrderStatus } from '@/utils/emailgenerator';
import { SendPendingOrderNot } from '@/lib/pushnotifications';
import { revalidatePath } from 'next/cache';
import axios from 'axios';
import { timingSafeEqual } from 'crypto';

// SEGURANÇA: comparação em tempo constante (o `!==` vaza, pelo tempo de
// resposta, quantos caracteres da senha batem).
function safeCompare(a: string, b: string) {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

async function refundCharge(chargeId: string) {
    try {
        const secretKey = process.env.PAGARME_SECRET_KEY;
        const pagarmeAuth = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;

        await axios.post(
            `https://api.pagar.me/core/v5/charges/${encodeURIComponent(chargeId)}/refund`,
            {},
            {
                headers: {
                    Authorization: pagarmeAuth,
                    'Content-Type': 'application/json',
                },
            },
        );
    } catch (refundError) {
        console.error(
            `❌ Erro de comunicação ao tentar estornar no Pagar.me:`,
            refundError,
        );
    }
}

export async function POST(request: Request) {
    try {
        const user = process.env.PAGARME_WEBHOOK_USER;
        const pass = process.env.PAGARME_WEBHOOK_PASS;
        // SEGURANÇA: se as variáveis não estiverem definidas, antes a senha
        // esperada virava "undefined:undefined". Agora recusa tudo.
        if (!user || !pass) {
            return NextResponse.json(
                { error: 'Webhook não configurado' },
                { status: 503 },
            );
        }

        const authHeader = request.headers.get('authorization') ?? '';
        const expectedAuth = `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;

        if (!safeCompare(authHeader, expectedAuth)) {
            console.log(authHeader, expectedAuth);

            return NextResponse.json(
                { error: 'Acesso não autorizado ao webhook' },
                { status: 401 },
            );
        }

        const body = await request.json();
        const { type, data } = body;

        console.log(`[Webhook Pagar.me] Evento recebido: ${type}`);

        const orderId =
            data?.code || data?.metadata?.order_id || data?.order?.code;

        if (!orderId || typeof orderId !== 'string') {
            console.warn(
                '⚠️ Evento recebido sem identificador de pedido (code/metadata).',
            );
            return NextResponse.json({ received: true }, { status: 200 });
        }

        switch (type) {
            case 'order.paid':
            case 'charge.paid': {
                const pagarmeOrderId = data?.id || data?.order?.id;
                const chargeId =
                    data?.charges?.[0]?.id ||
                    (type.startsWith('charge.') ? data?.id : null);

                console.log(
                    `✅ Pagamento APROVADO para o pedido: ${orderId} (Pagar.me Order: ${pagarmeOrderId})`,
                );

                const findOrder = await prisma.order.findUnique({
                    where: { id: orderId },
                });

                if (!findOrder) {
                    console.warn(
                        `⚠️ Pedido ${orderId} não encontrado no banco. Iniciando estorno automático.`,
                    );

                    if (chargeId) {
                        await refundCharge(chargeId);
                    } else {
                        console.error(
                            `❌ Não foi possível encontrar o ID da cobrança (chargeId) para realizar o estorno.`,
                        );
                    }

                    return NextResponse.json(
                        {
                            received: true,
                            warning: 'Order not found, refunded',
                        },
                        { status: 200 },
                    );
                }

                // SEGURANÇA/integridade: pedido já cancelado que recebeu
                // pagamento (ex.: Pix pago depois do cancelamento) é estornado,
                // em vez de voltar a "pago".
                if (findOrder.status === 'canceled') {
                    if (chargeId) await refundCharge(chargeId);
                    break;
                }

                // Evento repetido (o Pagar.me reenvia webhooks): não processa
                // de novo nem manda e-mails duplicados.
                if (['paid', 'sent', 'done'].includes(findOrder.status)) {
                    break;
                }

                await Promise.all([
                    sendEmail({
                        message: OrderStatus({
                            diffTitle: 'PAGAMENTO CONFIRMADO!',
                            diffMessage:
                                'Seu pagamento foi confirmado! Seu pedido será confirmado em breve!: ',
                            name: findOrder.customerName,
                            token: findOrder.cancelKey,
                            id: findOrder.id,
                        }),
                        title: 'Pagamento Confirmado!',
                        to: findOrder.customerEmail,
                    }),

                    SendPendingOrderNot({
                        orderId,
                        message: `Pagamento Confirmado!`,
                        body: `O pedido ${orderId} teve o pagamento confirmado!`,
                    }),

                    sendEmail({
                        message: NewOrder({
                            id: orderId,
                            diffTitle: 'PEDIDO PAGO!',
                            diffMessage:
                                'ATENÇÃO! Pedido Pago, prepare os produtos!',
                        }),
                        toLoja: true,
                        title: 'Pagamento Confirmado!',
                    }),
                ]);

                revalidatePath('/order/view');

                await prisma.order.update({
                    where: { id: orderId },
                    data: { status: 'paid', pagarmeid: chargeId },
                });

                break;
            }

            case 'order.payment_failed':
            case 'charge.payment_failed': {
                const failureReason =
                    data?.charges?.[0]?.last_transaction?.acquirer_message ||
                    'Transação recusada pela adquirente';

                console.log(
                    `❌ Pagamento RECUSADO para o pedido ${orderId}. Motivo: ${failureReason}`,
                );

                const failedChargeId =
                    data?.charges?.[0]?.id ||
                    (type.startsWith('charge.') ? data?.id : null);

                // SEGURANÇA/integridade: antes qualquer falha cancelava o
                // pedido, inclusive um já PAGO (ex.: falha de uma cobrança
                // antiga/duplicada). Agora só cancela se ainda aguarda
                // pagamento e a falha é da cobrança atual.
                await prisma.order.updateMany({
                    where: {
                        id: orderId,
                        status: { in: ['pending', 'pay_pending'] },
                        OR: [
                            { pagarmeid: null },
                            { pagarmeid: 'PROCESSING' },
                            ...(failedChargeId
                                ? [{ pagarmeid: failedChargeId }]
                                : []),
                        ],
                    },
                    data: { status: 'canceled' },
                });

                break;
            }

            case 'charge.refunded':
            case 'order.refunded': {
                const findOrder = await prisma.order.findUnique({
                    where: { id: orderId },
                });
                // Antes quebrava (findOrder!) se o pedido não existisse.
                if (!findOrder) break;

                await sendEmail({
                    title: 'Compra extornada!',
                    message: OrderStatus({
                        diffTitle: 'Valor devolvido!',
                        diffMessage:
                            'Devido ao cancelamento da compra a devolução do valor foi emitida!',
                        name: findOrder.customerName,
                        id: findOrder.id,
                        token: findOrder.cancelKey,
                    }),
                    to: findOrder.customerEmail,
                });

                revalidatePath('/order/view');
                break;
            }

            default:
                console.log(`ℹ️ Evento ${type} processado e ignorado.`);
        }

        return NextResponse.json({ received: true }, { status: 200 });
    } catch (error: any) {
        console.error('❌ Erro no processamento do Webhook:', error);
        // SEGURANÇA: não devolve a mensagem interna do erro para quem chamou.
        return NextResponse.json({ received: true }, { status: 200 });
    }
}
