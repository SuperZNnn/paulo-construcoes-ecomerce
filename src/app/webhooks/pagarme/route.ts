import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/mailer';
import { OrderStatus } from '@/utils/emailgenerator';
import { SendPendingOrderNot } from '@/actions/notifications';
import { revalidatePath } from 'next/cache';

export async function POST(request: Request) {
    try {
        const authHeader = request.headers.get('authorization');
        const credentials = `${process.env.PAGARME_WEBHOOK_USER}:${process.env.PAGARME_WEBHOOK_PASS}`;
        const expectedAuth = `Basic ${Buffer.from(credentials).toString('base64')}`;

        if (!authHeader || authHeader !== expectedAuth) {
            return NextResponse.json(
                { error: 'Acesso não autorizado ao webhook' },
                { status: 401 },
            );
        }

        const body = await request.json();
        const { type, data } = body;

        console.log(`[Webhook Pagar.me] Evento recebido: ${type}`);

        // 2. Extração do ID do Pedido local (code que criamos com dbOrder.id)
        const orderId =
            data?.code || data?.metadata?.order_id || data?.order?.code;

        if (!orderId) {
            console.warn(
                '⚠️ Evento recebido sem identificador de pedido (code/metadata).',
            );
            return NextResponse.json({ received: true }, { status: 200 });
        }

        // 3. Tratamento por tipo de evento
        switch (type) {
            case 'order.paid':
            case 'charge.paid': {
                const pagarmeOrderId = data?.id || data?.order?.id;
                console.log(
                    `✅ Pagamento APROVADO para o pedido: ${orderId} (Pagar.me Order: ${pagarmeOrderId})`,
                );

                const findOrder = await prisma.order.findUnique({
                    where: { id: orderId },
                });
                if (!findOrder) {
                    // Tratar devolução

                    return;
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
                        body: `O pedido ${orderId} teve o pagamento confirmado!`
                    })
                ])

                revalidatePath('/order/view')

                await prisma.order.update({
                    where: { id: orderId },
                    data: { status: 'paid' },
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

                await prisma.order.update({
                    where: { id: orderId },
                    data: { status: 'canceled' },
                });

                break;
            }

            default:
                console.log(`ℹ️ Evento ${type} processado e ignorado.`);
        }

        return NextResponse.json({ received: true }, { status: 200 });
    } catch (error: any) {
        console.error('❌ Erro no processamento do Webhook:', error);
        return NextResponse.json(
            { received: true, error: error.message },
            { status: 200 },
        );
    }
}
