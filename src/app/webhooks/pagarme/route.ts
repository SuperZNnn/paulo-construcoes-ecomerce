import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
    try {
        // 1. Validação da Autenticação Basic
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

        // 2. Extração do ID do Carrinho/Pedido local
        const cartId =
            data?.code || data?.metadata?.cart_id || data?.order?.code;
        console.log(data);

        if (!cartId) {
            console.warn(
                '⚠️ Evento recebido sem identificador de carrinho (code/metadata).',
            );
            return NextResponse.json({ received: true }, { status: 200 });
        }

        // 3. Tratamento por tipo de evento
        switch (type) {
            case 'order.paid':
            case 'charge.paid': {
                const pagarmeOrderId = data?.id || data?.order?.id;
                console.log(
                    `✅ Pagamento APROVADO para o carrinho: ${cartId} (Pagar.me Order: ${pagarmeOrderId})`,
                );

                // Atualizar status no banco de dados via Prisma
                // Ajuste o nome do model e do campo de acordo com o seu schema.prisma
                // await prisma.carrinho.update({
                //   where: { id: cartId },
                //   data: {
                //     status: 'PAGO',
                //     pagarmeOrderId: pagarmeOrderId,
                //   },
                // }).catch(async () => {
                //   // Fallback caso seu model seja "Order" / "Pedido"
                //   await prisma.pedido.update({
                //     where: { id: cartId },
                //     data: { status: 'PAGO' },
                //   });
                // });

                break;
            }

            case 'order.payment_failed':
            case 'charge.payment_failed': {
                const failureReason =
                    data?.charges?.[0]?.last_transaction?.acquirer_message ||
                    'Transação recusada pela adquirente';

                console.log(
                    `❌ Pagamento RECUSADO para o carrinho ${cartId}. Motivo: ${failureReason}`,
                );

                // await prisma.carrinho.update({
                //   where: { id: cartId },
                //   data: { status: 'CANCELADO' },
                // }).catch(async () => {
                //   await prisma.pedido.update({
                //     where: { id: cartId },
                //     data: { status: 'CANCELADO' },
                //   });
                // });

                break;
            }

            default:
                console.log(`ℹ️ Evento ${type} processado e ignorado.`);
        }

        return NextResponse.json({ received: true }, { status: 200 });
    } catch (error: any) {
        console.error('❌ Erro no processamento do Webhook:', error);
        // Retorna 200 mesmo em erro de banco para evitar retentativas infinitas do Pagar.me durante testes
        return NextResponse.json(
            { received: true, error: error.message },
            { status: 200 },
        );
    }
}
