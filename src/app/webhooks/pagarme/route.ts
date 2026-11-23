import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/mailer';
import { NewOrder, OrderStatus } from '@/utils/emailgenerator';
import { SendPendingOrderNot } from '@/lib/pushnotifications';
import { revalidatePath } from 'next/cache';
import { timingSafeEqual } from 'crypto';
import { refundPagarmeCharge } from '@/lib/pagarmerefund';

// ---------------------------------------------------------------------------
// SEGURANÇA — como o webhook é validado
// ---------------------------------------------------------------------------
// A Pagar.me (produção) não está enviando o cabeçalho de Basic Auth, mesmo com
// "Habilitar autenticação" ativo. Por isso o corpo do webhook NÃO é confiável
// e é usado só como gatilho: o servidor consulta a própria Pagar.me (com a
// chave secreta) e só usa o que ela devolver — código do nosso pedido e o
// status real da cobrança. Um webhook forjado ("pedido pago") não tem efeito,
// porque a consulta mostra o status verdadeiro.
//
// O Basic Auth continua valendo como camada extra: se o cabeçalho vier com
// credenciais ERRADAS, a requisição é recusada.

const PAGARME_API = 'https://api.pagar.me/core/v5';

function pagarmeAuthHeader() {
    const secretKey = process.env.PAGARME_SECRET_KEY;
    if (!secretKey) return null;
    return `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;
}

// Comparação em tempo constante (o `!==` vaza, pelo tempo de resposta,
// quantos caracteres da senha batem).
function safeCompare(a: string, b: string) {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/** Tira aspas coladas junto no valor da variável (comum na Vercel). */
function cleanEnv(value: string | undefined) {
    const v = (value ?? '').trim();
    const quoted = /^(["'])(.*)\1$/.exec(v);
    return quoted ? quoted[2] : v;
}

/** Lê "Basic base64(usuario:senha)" (esquema em qualquer caixa). */
function parseBasicAuth(header: string) {
    const match = /^\s*basic\s+(\S+)\s*$/i.exec(header);
    if (!match) return null;

    const decoded = Buffer.from(match[1], 'base64').toString('utf8');
    const sep = decoded.indexOf(':');
    if (sep < 0) return null;

    return { user: decoded.slice(0, sep), pass: decoded.slice(sep + 1) };
}

/** Aceita também o valor codificado em URL (ex.: '#' enviado como '%23'). */
function matches(received: string, expected: string) {
    if (safeCompare(received, expected)) return true;
    try {
        return safeCompare(decodeURIComponent(received), expected);
    } catch {
        return false;
    }
}

/**
 * true = credenciais certas; false = cabeçalho presente mas ERRADO;
 * null = sem cabeçalho (ou Basic Auth não configurado no servidor).
 */
function checkBasicAuth(request: Request): boolean | null {
    const user = cleanEnv(process.env.PAGARME_WEBHOOK_USER);
    const pass = cleanEnv(process.env.PAGARME_WEBHOOK_PASS);
    const header = request.headers.get('authorization') ?? '';

    if (!header || !user || !pass) return null;

    const received = parseBasicAuth(header);
    return (
        !!received && matches(received.user, user) && matches(received.pass, pass)
    );
}

/** Erro temporário (rede/Pagar.me fora): o webhook pede reenvio. */
class PagarmeUnavailable extends Error {}

/** null = não existe na Pagar.me (4xx). Lança PagarmeUnavailable se cair. */
async function pagarmeGet(path: string, auth: string): Promise<any | null> {
    let res: Response;
    try {
        res = await fetch(`${PAGARME_API}/${path}`, {
            headers: { Authorization: auth },
            cache: 'no-store',
            signal: AbortSignal.timeout(10_000),
        });
    } catch {
        throw new PagarmeUnavailable();
    }

    if (res.status >= 500 || res.status === 429) throw new PagarmeUnavailable();
    if (!res.ok) return null;
    return res.json();
}

type VerifiedEvent = {
    /** Id do NOSSO pedido (campo `code` na Pagar.me). */
    orderId: string;
    /** Cobrança envolvida no evento, como está AGORA na Pagar.me. */
    charge: {
        id: string;
        status: string;
        acquirerMessage?: string;
        /** Resultado do antifraude (approved, reproved...). */
        antifraudStatus?: string;
        /** credit_card, debit_card, pix... (da Pagar.me). */
        paymentMethod: string;
        /** Parcelas (cartão de crédito). */
        installments?: number;
    } | null;
};

const asId = (v: unknown) =>
    typeof v === 'string' && /^[\w-]{1,100}$/.test(v) ? v : null;

/**
 * Busca na Pagar.me o pedido/cobrança citados no webhook. Retorna null se não
 * existirem lá (webhook forjado ou de outra conta).
 */
async function verifyEvent(
    type: string,
    data: any,
    auth: string,
): Promise<VerifiedEvent | null> {
    const id = asId(data?.id);
    if (!id) return null;

    let order: any = null;
    let charge: any = null;

    if (type.startsWith('order.')) {
        order = await pagarmeGet(`orders/${encodeURIComponent(id)}`, auth);
        if (!order) return null;
    } else if (type.startsWith('charge.')) {
        charge = await pagarmeGet(`charges/${encodeURIComponent(id)}`, auth);
        if (!charge) return null;

        // Id do pedido na Pagar.me: da cobrança consultada ou, se ela não
        // trouxer, do corpo do webhook — usado só como chave de busca: o
        // pedido só vale se contiver esta cobrança.
        const pOrderId = asId(charge.order?.id) ?? asId(data?.order?.id);
        if (pOrderId) {
            order = await pagarmeGet(
                `orders/${encodeURIComponent(pOrderId)}`,
                auth,
            );
            const ownsCharge =
                Array.isArray(order?.charges) &&
                order.charges.some((c: any) => c?.id === charge.id);
            if (!ownsCharge) order = null;
        }
    } else {
        return null;
    }

    const orderId =
        asId(order?.code) ??
        asId(order?.metadata?.order_id) ??
        asId(charge?.order?.code) ??
        asId(charge?.code);
    if (!orderId) return null;

    // Evento de pedido: escolhe a cobrança que combina com o evento.
    if (!charge) {
        const charges: any[] = Array.isArray(order?.charges) ? order.charges : [];
        const wanted = type.endsWith('.paid')
            ? 'paid'
            : type.endsWith('.payment_failed')
              ? 'failed'
              : type.endsWith('.refunded')
                ? 'refunded'
                : null;
        charge =
            (wanted && charges.find((c) => c?.status === wanted)) ??
            charges[charges.length - 1] ??
            null;
    }

    return {
        orderId,
        charge: asId(charge?.id)
            ? {
                  id: charge.id,
                  status: String(charge.status ?? ''),
                  acquirerMessage:
                      charge.last_transaction?.acquirer_message ?? undefined,
                  paymentMethod: String(charge.payment_method ?? ''),
                  installments:
                      Number(charge.last_transaction?.installments) ||
                      undefined,
                  antifraudStatus:
                      charge.last_transaction?.antifraud_response?.status ??
                      undefined,
              }
            : null,
    };
}

/** Status do antifraude que significam "reprovado". */
function isAntifraudRejected(status: string | undefined) {
    return ['reproved', 'failed', 'error'].includes(String(status ?? ''));
}

async function refundCharge(chargeId: string, auth: string) {
    try {
        const res = await fetch(
            `${PAGARME_API}/charges/${encodeURIComponent(chargeId)}/refund`,
            {
                method: 'POST',
                headers: {
                    Authorization: auth,
                    'Content-Type': 'application/json',
                },
                body: '{}',
                signal: AbortSignal.timeout(10_000),
            },
        );
        if (!res.ok) {
            console.error(
                `❌ Pagar.me recusou o estorno da cobrança ${chargeId}: HTTP ${res.status}`,
            );
        }
    } catch (refundError) {
        console.error(
            `❌ Erro de comunicação ao tentar estornar no Pagar.me:`,
            refundError,
        );
    }
}

export async function POST(request: Request) {
    try {
        const auth = pagarmeAuthHeader();
        if (!auth) {
            return NextResponse.json(
                { error: 'Webhook não configurado' },
                { status: 503 },
            );
        }

        // Cabeçalho presente mas com credenciais erradas: recusa.
        if (checkBasicAuth(request) === false) {
            return NextResponse.json(
                { error: 'Acesso não autorizado ao webhook' },
                { status: 401 },
            );
        }

        const body = await request.json().catch(() => null);
        const type = typeof body?.type === 'string' ? body.type : '';
        const data = body?.data;

        console.log(`[Webhook Pagar.me] Evento recebido: ${type}`);

        const handled = [
            'order.paid',
            'charge.paid',
            'order.payment_failed',
            'charge.payment_failed',
            'order.refunded',
            'charge.refunded',
        ];
        if (!handled.includes(type)) {
            console.log(`ℹ️ Evento ${type} ignorado.`);
            return NextResponse.json({ received: true }, { status: 200 });
        }

        // SEGURANÇA: nada do corpo é usado daqui para baixo, só o que a
        // Pagar.me confirmar.
        let verified: VerifiedEvent | null;
        try {
            verified = await verifyEvent(type, data, auth);
        } catch (err) {
            if (err instanceof PagarmeUnavailable) {
                // Não confirma o recebimento: a Pagar.me reenvia depois.
                console.error(
                    `❌ [Webhook Pagar.me] ${type}: não foi possível consultar a Pagar.me. Pedindo reenvio.`,
                );
                return NextResponse.json(
                    { error: 'Tente novamente' },
                    { status: 503 },
                );
            }
            throw err;
        }
        if (!verified) {
            console.warn(
                `⚠️ [Webhook Pagar.me] ${type}: pedido/cobrança não confirmado na Pagar.me. Ignorado.`,
            );
            return NextResponse.json({ received: true }, { status: 200 });
        }

        const { orderId, charge } = verified;

        switch (type) {
            case 'order.paid':
            case 'charge.paid': {
                if (charge?.status !== 'paid') {
                    console.warn(
                        `⚠️ ${type} para ${orderId}, mas a cobrança está "${charge?.status}" na Pagar.me. Ignorado.`,
                    );
                    break;
                }

                console.log(
                    `✅ Pagamento APROVADO para o pedido: ${orderId} (cobrança ${charge.id})`,
                );

                const findOrder = await prisma.order.findUnique({
                    where: { id: orderId },
                });

                if (!findOrder) {
                    console.warn(
                        `⚠️ Pedido ${orderId} não encontrado no banco. Iniciando estorno automático.`,
                    );
                    await refundCharge(charge.id, auth);

                    return NextResponse.json(
                        {
                            received: true,
                            warning: 'Order not found, refunded',
                        },
                        { status: 200 },
                    );
                }

                // Pedido já cancelado que recebeu pagamento (ex.: Pix pago
                // depois do cancelamento) é estornado, em vez de voltar a
                // "pago".
                if (findOrder.status === 'canceled') {
                    await refundCharge(charge.id, auth);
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

                // Pago no cartão: o cliente pagou o preço de cartão, então o
                // total do pedido (o que aparece no dashboard) passa a ser
                // esse. O frete continua separado, no campo `shipping`.
                const paidWithCard = ['credit_card', 'debit_card'].includes(
                    charge.paymentMethod,
                );

                await prisma.order.update({
                    where: { id: orderId },
                    data: {
                        status: 'paid',
                        pagarmeid: charge.id,
                        ...(paidWithCard
                            ? { totalAmount: findOrder.totalAmountCard }
                            : {}),
                    },
                });

                // Forma de pagamento (aparece no admin). Separado de propósito:
                // se falhar (ex.: coluna ainda não criada no banco), o pedido
                // continua marcado como pago.
                if (charge.paymentMethod) {
                    await prisma.order
                        .update({
                            where: { id: orderId },
                            data: {
                                paymentMethod: charge.paymentMethod.slice(0, 30),
                                installments:
                                    charge.paymentMethod === 'credit_card' &&
                                    charge.installments
                                        ? Math.min(Math.trunc(charge.installments), 24)
                                        : null,
                            },
                        })
                        .catch((err) =>
                            console.error(
                                `⚠️ Não foi possível salvar a forma de pagamento do pedido ${orderId}:`,
                                err?.message ?? err,
                            ),
                        );
                }

                revalidatePath('/order/view');
                break;
            }

            case 'order.payment_failed':
            case 'charge.payment_failed': {
                if (charge?.status !== 'failed') {
                    console.warn(
                        `⚠️ ${type} para ${orderId}, mas a cobrança está "${charge?.status}" na Pagar.me. Ignorado.`,
                    );
                    break;
                }

                console.log(
                    `❌ Pagamento RECUSADO para o pedido ${orderId}. Banco: ${charge.acquirerMessage ?? 'sem mensagem'} | Antifraude: ${charge.antifraudStatus ?? 'n/a'}`,
                );

                // Reprovado pelo ANTIFRAUDE: o pedido NÃO é cancelado. Só
                // garante que o valor volta para o cliente (desfaz a
                // autorização, se o banco chegou a aprovar) e libera o pedido
                // para ele tentar de novo (outro cartão ou Pix).
                if (isAntifraudRejected(charge.antifraudStatus)) {
                    const refund = await refundPagarmeCharge(charge.id);
                    if (!refund.ok)
                        console.error(
                            `❌ Antifraude reprovou o pedido ${orderId}, mas o estorno da cobrança ${charge.id} falhou: ${refund.message}`,
                        );

                    await prisma.order.updateMany({
                        where: { id: orderId, pagarmeid: charge.id },
                        data: { pagarmeid: null },
                    });

                    console.log(
                        `↩️ Pedido ${orderId} mantido (antifraude). Cobrança ${charge.id} estornada/cancelada.`,
                    );
                    revalidatePath('/order/view');
                    break;
                }

                // Só cancela se ainda aguarda pagamento e a falha é da
                // cobrança atual (não cancela pedido já pago por falha de uma
                // cobrança antiga/duplicada).
                await prisma.order.updateMany({
                    where: {
                        id: orderId,
                        status: { in: ['pending', 'pay_pending'] },
                        OR: [
                            { pagarmeid: null },
                            { pagarmeid: 'PROCESSING' },
                            { pagarmeid: charge.id },
                        ],
                    },
                    data: { status: 'canceled' },
                });

                break;
            }

            case 'order.refunded':
            case 'charge.refunded': {
                if (charge?.status !== 'refunded') {
                    console.warn(
                        `⚠️ ${type} para ${orderId}, mas a cobrança está "${charge?.status}" na Pagar.me. Ignorado.`,
                    );
                    break;
                }

                const findOrder = await prisma.order.findUnique({
                    where: { id: orderId },
                });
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
        }

        return NextResponse.json({ received: true }, { status: 200 });
    } catch (error: any) {
        console.error('❌ Erro no processamento do Webhook:', error);
        // Não devolve a mensagem interna do erro para quem chamou.
        return NextResponse.json({ received: true }, { status: 200 });
    }
}
