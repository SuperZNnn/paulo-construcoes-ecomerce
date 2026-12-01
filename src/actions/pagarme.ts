'use server';

import { verifyToken } from '@/lib/tokens';
import { getProductInfo } from './commerce';
import { prisma } from '@/lib/prisma';
import { JsonValue } from '@prisma/client/runtime/client';
import { sendEmail } from '@/lib/mailer';
import { NewOrder, OrderStatus } from '@/utils/emailgenerator';
import { cookies } from 'next/headers';
import { signToken } from '@/lib/tokens';
import { getSession } from './auth';

import { SendPendingOrderNot } from '@/lib/pushnotifications';
import { rateLimitByIp } from '@/lib/ratelimit';
import { isValidEmail, normalizeCart } from '@/utils/security';
import { isValidCpf } from '@/utils/validators';
import { getLojaAberta } from '@/lib/loja';
import { refundPagarmeCharge } from '@/lib/pagarmerefund';
import {
    formatQuantity,
    isValidQuantity,
    lineTotalCents,
    unitFromDetails,
} from '@/utils/units';

export interface CustomerPayload {
    name: string;
    email: string;
    cpf: string;
    phoneArea: string;
    phoneNumber: string;
    formatedPhone: string;
}

export interface PixCustomerPayload {
    name: string;
    email: string;
    cpf: string;
    phoneArea: string;
    phoneNumber: string;
}

export interface PixPaymentPayload {
    cartjwt: string;
    /** Chave do pedido (cancelKey, a mesma do link do e-mail). */
    orderKey: string;
    customer: PixCustomerPayload;
}

export interface PaymentPayload {
    cartjwt: string;
    /** Chave do pedido (cancelKey, a mesma do link do e-mail). */
    orderKey: string;
    // PCI-DSS: o número do cartão e o CVV não passam pelo servidor. O navegador
    // gera um token na Pagar.me (chave pública) e só esse token chega aqui.
    cardToken: string;
    customer: CustomerPayload;
    address?: JsonValue;
    paymentType?: 'credit_card' | 'debit_card'; // Suporte para crédito ou débito
    installments?: number;
    /**
     * Endereço da fatura do cartão (pedido no modal de pagamento). Vai só
     * para a Pagar.me (antifraude) — NÃO é salvo no banco e NÃO muda o
     * endereço de entrega do pedido.
     */
    billingAddress: BillingAddressPayload;
}

export interface BillingAddressPayload {
    zipCode: string;
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string;
}

const UFS = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS',
    'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC',
    'SP', 'SE', 'TO',
];

/** Valida o endereço de cobrança e converte para o formato da Pagar.me. */
function toPagarmeBillingAddress(raw: unknown) {
    const b = (raw ?? {}) as Record<string, unknown>;
    const text = (v: unknown, max: number) =>
        typeof v === 'string' ? v.trim().slice(0, max) : '';

    const zip = text(b.zipCode, 9).replace(/\D/g, '');
    const street = text(b.street, 120);
    const number = text(b.number, 10);
    const complement = text(b.complement, 60);
    const neighborhood = text(b.neighborhood, 60);
    const city = text(b.city, 60);
    const state = text(b.state, 2).toUpperCase();

    if (
        zip.length !== 8 ||
        street.length < 2 ||
        !number ||
        neighborhood.length < 2 ||
        city.length < 2 ||
        !UFS.includes(state)
    )
        return null;

    return {
        // Formato da Pagar.me: "Número, Rua, Bairro".
        line_1: `${number}, ${street}, ${neighborhood}`,
        ...(complement ? { line_2: complement } : {}),
        zip_code: zip,
        city,
        state,
        country: 'BR',
    };
}

// Mesma regra do modal de pagamento — repetida aqui porque o servidor não pode
// confiar no número de parcelas enviado pelo navegador.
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
    return 10;
}

/** SEGURANÇA: validação dos dados do cliente no servidor. */
function validateCustomer(customer: Partial<CustomerPayload> | undefined) {
    if (!customer || typeof customer !== 'object') return false;
    const { name, email, cpf, phoneArea, phoneNumber } = customer;

    return (
        typeof name === 'string' &&
        name.trim().length >= 2 &&
        name.length <= 100 &&
        isValidEmail(email) &&
        typeof cpf === 'string' &&
        isValidCpf(cpf) &&
        typeof phoneArea === 'string' &&
        /^\d{2}$/.test(phoneArea.replace(/\D/g, '')) &&
        typeof phoneNumber === 'string' &&
        /^\d{8,9}$/.test(phoneNumber.replace(/\D/g, ''))
    );
}

const PROCESSING = 'PROCESSING';

/**
 * Item para a Pagar.me. Ela só aceita quantidade INTEIRA: em kg/metro
 * quebrado (ex.: 2,4 kg) o item vai como 1 x valor da linha, com a
 * quantidade na descrição. O total é o mesmo de lineTotalCents.
 */
function pagarmeItem(
    product: { productName: string; code: string | null; id: string; details: unknown },
    unitPrice: number,
    quantity: number,
) {
    const code = product.code || product.id;
    if (Number.isInteger(quantity))
        return {
            amount: Math.round(unitPrice * 100),
            description: product.productName,
            quantity,
            code,
        };

    return {
        amount: lineTotalCents(unitPrice, quantity),
        description: `${product.productName} (${formatQuantity(quantity, unitFromDetails(product.details))})`.slice(0, 256),
        quantity: 1,
        code,
    };
}

/**
 * Trava o pedido antes de cobrar: só um pagamento por vez e só em pedido
 * aguardando pagamento. Retorna o pagarmeid anterior (ou null) se travou.
 *
 * SEGURANÇA: exige a chave do pedido (cancelKey) além do id. Sem ela, quem
 * soubesse só o id podia gerar Pix novos e invalidar o QR Code do cliente.
 */
async function claimOrderForPayment(orderId: unknown, orderKey: unknown) {
    if (
        typeof orderId !== 'string' ||
        typeof orderKey !== 'string' ||
        !orderId ||
        !orderKey ||
        orderId.length > 100 ||
        orderKey.length > 100
    )
        return { ok: false as const };

    // Loja fechada: pedidos não pagos são cancelados, nada pode ser cobrado.
    if (!(await getLojaAberta())) return { ok: false as const };

    const order = await prisma.order.findUnique({
        where: { id: orderId, cancelKey: orderKey },
    });
    if (!order || order.status !== 'pay_pending') return { ok: false as const };
    if (order.pagarmeid === PROCESSING) return { ok: false as const };

    const claimed = await prisma.order.updateMany({
        where: {
            id: orderId,
            cancelKey: orderKey,
            status: 'pay_pending',
            OR: [{ pagarmeid: null }, { pagarmeid: { not: PROCESSING } }],
        },
        data: { pagarmeid: PROCESSING },
    });
    if (claimed.count === 0) return { ok: false as const };

    return { ok: true as const, order, previousCharge: order.pagarmeid };
}

async function releaseOrder(orderId: string, value: string | null) {
    await prisma.order
        .updateMany({
            where: { id: orderId, pagarmeid: PROCESSING },
            data: { pagarmeid: value },
        })
        .catch(() => {});
}

/** Cancela uma cobrança anterior (ex.: Pix gerado antes) para evitar pagamento em dobro. */
async function cancelCharge(chargeId: string | null, authHeader: string) {
    if (!chargeId || chargeId === PROCESSING) return;
    try {
        await fetch(
            `https://api.pagar.me/core/v5/charges/${encodeURIComponent(chargeId)}`,
            { method: 'DELETE', headers: { Authorization: authHeader } },
        );
    } catch (err) {
        console.error('Erro ao cancelar cobrança anterior:', err);
    }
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
    if (!(await getLojaAberta())) {
        return {
            success: false,
            error: 'A loja está fechada no momento. Tente novamente mais tarde.',
            status: 423,
        };
    }

    // SEGURANÇA: limita criação de pedidos (cada pedido manda e-mails/push).
    if (!(await rateLimitByIp('create-order', 10, 60 * 60 * 1000))) {
        return {
            success: false,
            error: 'Muitos pedidos em pouco tempo. Tente mais tarde.',
            status: 429,
        };
    }

    if (!validateCustomer(customer)) {
        return {
            success: false,
            error: 'Dados do cliente inválidos.',
            status: 400,
        };
    }

    // Endereço precisa ser um objeto pequeno.
    if (
        !address ||
        typeof address !== 'object' ||
        Array.isArray(address) ||
        JSON.stringify(address).length > 2000
    ) {
        return {
            success: false,
            error: 'Endereço inválido.',
            status: 400,
        };
    }

    const getCart = await verifyToken({ token: cartjwt, typ: 'cart' });
    if (!getCart.success) {
        return {
            success: false,
            error: 'Carrinho inválido ou expirado.',
            status: 400,
        };
    }

    // SEGURANÇA: revalida itens/quantidades mesmo vindo de um token assinado.
    const cartData = normalizeCart((getCart.data as any).cart);

    if (!cartData || cartData.length === 0) {
        return {
            success: false,
            error: 'O carrinho está vazio.',
            status: 400,
        };
    }

    let totalAmountInCents = 0; // Valor à vista (Pix / Base) -> usando prices.price
    let totalAmountInCentsCard = 0; // Valor com acréscimo (Cartão) -> usando prices.promo
    const orderItemsForDb = [];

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

        // Produto por unidade: só inteiro. Kg/metro: aceita quebrado.
        if (!isValidQuantity(item.quantity, unitFromDetails(product.details))) {
            return {
                success: false,
                error: `Quantidade inválida para ${product.productName}.`,
                status: 400,
            };
        }

        // SEGURANÇA: confere estoque no momento do pedido.
        if (item.quantity > product.estoque) {
            return {
                success: false,
                error: `Estoque insuficiente para ${product.productName}.`,
                status: 409,
            };
        }

        const prices = product.prices as { promo: number; price: number };

        // price = valor padrão (Pix)
        totalAmountInCents += lineTotalCents(prices.price, item.quantity);

        // promo = valor do cartão (com acréscimo)
        totalAmountInCentsCard += lineTotalCents(prices.promo, item.quantity);

        orderItemsForDb.push({
            productId: product.id,
            quantity: item.quantity,
            unitPrice: prices.price,
            // Estoque no momento do pedido (aparece no PDF de controle do admin).
            stockAtOrder: product.estoque,
        });
    }

    const cleanCpf = customer.cpf.replace(/\D/g, '');

    const dbOrder = await prisma.order.create({
        data: {
            customerNumber: String(customer.formatedPhone).slice(0, 30),
            status: 'pending',
            totalAmount: totalAmountInCents / 100,
            totalAmountCard: totalAmountInCentsCard / 100,
            customerName: customer.name.trim(),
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
        }),
        sendEmail({
            message: NewOrder({
                id: dbOrder.id,
            }),
            toLoja: true,
            title: 'Novo pedido!',
        }),
    ]);

    return {
        status: 200,
        success: true,
        data: {
            orderid: dbOrder.id,
            // Token exigido pela página do pedido (o mesmo do link enviado por e-mail).
            token: dbOrder.cancelKey,
        },
    };
}

/** Endereço da loja: usado em pedidos "Retire na Loja" (sem endereço). */
const STORE_ADDRESS = {
    line_1: '54, Praça Prof. José Mendes, Centro',
    zip_code: '55870000',
    city: 'Timbaúba',
    state: 'PE',
    country: 'BR',
};

/**
 * Endereço no formato da Pagar.me ("Número, Rua"). Pedido de retirada usa o
 * endereço da loja (produção recusa endereço vazio).
 */
function pagarmeAddress(address: unknown) {
    const a = (address ?? {}) as { street?: unknown; number?: unknown };
    const street = String(a.street ?? '').trim();
    const number = String(a.number ?? '').trim();

    if (!street) return STORE_ADDRESS;

    return {
        ...STORE_ADDRESS,
        line_1: `${number || 'S/N'}, ${street}`.slice(0, 256),
    };
}

/** Loga o motivo detalhado da recusa da Pagar.me. */
function logPagarmeFailure(label: string, httpStatus: number, data: any) {
    const charge = data?.charges?.[0];
    const tx = charge?.last_transaction;

    console.error(
        label,
        JSON.stringify({
            httpStatus,
            orderStatus: data?.status,
            message: data?.message,
            errors: data?.errors,
            chargeStatus: charge?.status,
            transactionStatus: tx?.status,
            acquirerMessage: tx?.acquirer_message,
            acquirerReturnCode: tx?.acquirer_return_code,
            gatewayErrors: tx?.gateway_response?.errors,
            antifraud: tx?.antifraud_response,
        }),
    );
}

/** Mensagem para o cliente a partir da resposta da Pagar.me. */
function pagarmeErrorMessage(data: any, fallback: string): string {
    const tx = data?.charges?.[0]?.last_transaction;
    const errors = data?.errors;
    const firstError = Array.isArray(errors)
        ? errors[0]?.message
        : errors && typeof errors === 'object'
          ? (Object.values(errors).flat()[0] as string | undefined)
          : undefined;

    // O banco pode ter APROVADO e a Pagar.me ter reprovado depois (ex.:
    // antifraude). Nesse caso a mensagem do banco é "Transação aprovada com
    // sucesso" — mostrar isso num erro confundia o cliente.
    const bankApproved =
        tx?.success === true || tx?.acquirer_return_code === '0000';
    const antifraudStatus = String(tx?.antifraud_response?.status ?? '');
    const antifraudRejected = ['reproved', 'failed', 'error'].includes(
        antifraudStatus,
    );

    if (antifraudRejected)
        return 'Pagamento não aprovado pela análise de segurança. Tente outro cartão ou pague com Pix.';

    return (
        firstError ||
        data?.message ||
        tx?.gateway_response?.errors?.[0]?.message ||
        (!bankApproved ? tx?.acquirer_message : undefined) ||
        fallback
    );
}

export async function processCardPaymentAction(payload: PaymentPayload) {
    const {
        cartjwt,
        orderKey,
        cardToken,
        customer,
        paymentType = 'credit_card',
        installments = 1,
    } = payload ?? ({} as PaymentPayload);

    if (
        typeof cartjwt !== 'string' ||
        typeof cardToken !== 'string' ||
        !/^token_[\w-]{1,100}$/.test(cardToken) ||
        !['credit_card', 'debit_card'].includes(paymentType) ||
        !Number.isInteger(installments) ||
        installments < 1
    ) {
        return { success: false, error: 'Dados de pagamento inválidos.' };
    }

    const billingAddress = toPagarmeBillingAddress(payload?.billingAddress);
    if (!billingAddress) {
        return {
            success: false,
            error: 'Endereço de cobrança do cartão inválido. Confira CEP, rua, número, bairro, cidade e estado.',
        };
    }

    if (!(await rateLimitByIp('card-payment', 10, 15 * 60 * 1000))) {
        return {
            success: false,
            error: 'Muitas tentativas. Tente novamente mais tarde.',
        };
    }

    const secretKey = process.env.PAGARME_SECRET_KEY;
    if (!secretKey) {
        return {
            success: false,
            error: 'Pagamento indisponível no momento.',
        };
    }
    const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;

    // SEGURANÇA: só cobra pedido em "aguardando pagamento" e um por vez.
    const claim = await claimOrderForPayment(cartjwt, orderKey);
    if (!claim.ok) {
        return {
            success: false,
            status: 409,
            error: 'Este pedido não está disponível para pagamento.',
        };
    }
    const dbOrder = claim.order;

    try {
        let totalAmountInCents = 0;
        const orderItemsForPagarme = [];

        const cartData = dbOrder.items as Array<{
            productId: string;
            quantity: number;
            id: string;
        }>;

        for (const item of cartData) {
            const productRes = await getProductInfo(item.productId);

            if (!productRes.success || !productRes.data) {
                await releaseOrder(dbOrder.id, claim.previousCharge);
                return {
                    success: false,
                    error: `Produto não encontrado ou indisponível (ID: ${item.productId}).`,
                };
            }

            const product = productRes.data;
            const prices = product.prices as { promo: number; price: number };

            // Para cartão (crédito/débito), usamos o valor `promo` (com acréscimo)
            totalAmountInCents += lineTotalCents(prices.promo, item.quantity);

            orderItemsForPagarme.push(
                pagarmeItem(product, prices.promo, item.quantity),
            );
        }

        const shippingAmountInCents = Math.round(
            Number(dbOrder.shipping) * 100,
        );

        if (
            !Number.isFinite(shippingAmountInCents) ||
            shippingAmountInCents < 0
        ) {
            await releaseOrder(dbOrder.id, claim.previousCharge);
            return {
                success: false,
                error: 'Valor de frete inválido.',
            };
        }

        // SEGURANÇA: parcelas limitadas pelo valor, calculado no servidor.
        const maxInstallments = calculateMaxInstallments(
            (totalAmountInCents + shippingAmountInCents) / 100,
        );
        const safeInstallments =
            paymentType === 'debit_card'
                ? 1
                : Math.min(installments, maxInstallments);

        // SEGURANÇA: nome/e-mail/CPF vêm do pedido salvo, não do navegador.
        const phoneArea = String(customer?.phoneArea ?? '').replace(/\D/g, '');
        const phoneNumber = String(customer?.phoneNumber ?? '').replace(
            /\D/g,
            '',
        );
        // Entrega: endereço do pedido (definido antes do pagamento).
        const address = pagarmeAddress(dbOrder.address);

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
                    name: dbOrder.customerName,
                    email: dbOrder.customerEmail,
                    type: 'individual',
                    document: dbOrder.customerCpf,
                    phones: {
                        mobile_phone: {
                            country_code: '55',
                            area_code: phoneArea,
                            number: phoneNumber,
                        },
                    },
                    // Pagador: endereço de cobrança informado no pagamento.
                    address: billingAddress,
                },
                shipping: {
                    amount: shippingAmountInCents,
                    description: 'Entrega Padrão',
                    recipient_name: dbOrder.customerName,
                    recipient_phone: `${phoneArea}${phoneNumber}`,
                    address,
                },
                payments: [
                    {
                        payment_method: paymentType,
                        [paymentType === 'debit_card'
                            ? 'debit_card'
                            : 'credit_card']: {
                            installments: safeInstallments,
                            statement_descriptor: 'PAULO CONST',
                            card_token: cardToken,
                            // Antifraude de produção exige endereço de
                            // cobrança junto do cartão tokenizado.
                            card: { billing_address: billingAddress },
                        },
                    },
                ],
            }),
        });

        const data = await response.json();
        const charge = data?.charges?.[0];

        if (!response.ok || data?.status === 'failed' || !charge?.id) {
            logPagarmeFailure(
                'Pagar.me recusou o pagamento com cartão:',
                response.status,
                data,
            );
            // Reprovado pelo antifraude: o banco pode ter autorizado o valor.
            // Desfaz a cobrança para o dinheiro voltar; o pedido continua
            // aberto (não é cancelado) para o cliente tentar de novo.
            const antifraudStatus = String(
                charge?.last_transaction?.antifraud_response?.status ?? '',
            );
            if (
                charge?.id &&
                ['reproved', 'failed', 'error'].includes(antifraudStatus)
            ) {
                const refund = await refundPagarmeCharge(charge.id);
                if (!refund.ok)
                    console.error(
                        `❌ Antifraude reprovou o pedido ${dbOrder.id}, mas o estorno da cobrança ${charge.id} falhou: ${refund.message}`,
                    );
            }

            await releaseOrder(dbOrder.id, claim.previousCharge);
            return {
                success: false,
                error: pagarmeErrorMessage(
                    data,
                    'Pagamento recusado. Confira os dados do cartão ou tente outro cartão.',
                ),
            };
        }

        // Guarda o id da cobrança (usado no estorno ao cancelar) e cancela um
        // Pix gerado antes para o mesmo pedido, evitando pagamento em dobro.
        await prisma.order.update({
            where: { id: dbOrder.id },
            data: { pagarmeid: charge.id },
        });
        await cancelCharge(claim.previousCharge, authHeader);

        try {
            await removePurchasedFromCart(
                cartData.map((item) => item.productId),
            );
        } catch (cartError) {
            console.error(
                'Erro ao atualizar o carrinho após o pagamento:',
                cartError,
            );
        }

        await sendEmail({
            message: OrderStatus({
                diffMessage: 'Confirme o Pagamento do seu pedido: ',
                name: dbOrder.customerName,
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
        await releaseOrder(dbOrder.id, claim.previousCharge);
        return {
            success: false,
            error: 'Falha na comunicação com o servidor de pagamentos.',
        };
    }
}

/** Remove do carrinho do usuário os produtos que acabaram de ser comprados. */
async function removePurchasedFromCart(purchasedProductIds: string[]) {
    const session = await getSession();
    if (session && session.success && session.data) {
        const userEmail = (session.data as { email: string }).email;
        await prisma.clientCart.deleteMany({
            where: { userEmail, productId: { in: purchasedProductIds } },
        });
        return;
    }

    const cookieStore = await cookies();
    const cartToken = cookieStore.get('cart');
    if (!cartToken) return;

    const result = await verifyToken({ token: cartToken.value, typ: 'cart' });
    const current = result.success
        ? (normalizeCart((result.data as any).cart) ?? [])
        : [];
    const remaining = current.filter(
        (item) => !purchasedProductIds.includes(item.productId),
    );

    if (remaining.length === 0) {
        cookieStore.delete('cart');
        return;
    }

    cookieStore.set({
        name: 'cart',
        value: signToken({ cart: remaining }, 'cart', '15m'),
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 15,
    });
}

export async function processPixPaymentAction(payload: PixPaymentPayload) {
    const { cartjwt, orderKey, customer } =
        payload ?? ({} as PixPaymentPayload);
    if (typeof cartjwt !== 'string') {
        return { success: false, status: 400, error: 'Pedido inválido.' };
    }

    if (!(await rateLimitByIp('pix-payment', 10, 15 * 60 * 1000))) {
        return {
            success: false,
            status: 429,
            error: 'Muitas tentativas. Tente novamente mais tarde.',
        };
    }

    const secretKey = process.env.PAGARME_SECRET_KEY;
    if (!secretKey) {
        return {
            success: false,
            status: 500,
            error: 'Pagamento indisponível no momento.',
        };
    }
    const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;

    // SEGURANÇA: mesma trava do cartão (um pagamento por vez, só em pay_pending).
    const claim = await claimOrderForPayment(cartjwt, orderKey);
    if (!claim.ok) {
        return {
            success: false,
            status: 409,
            error: 'Este pedido não está mais pendente.',
        };
    }
    const dbOrder = claim.order;

    try {
        const cartData = dbOrder.items as Array<{
            productId: string;
            quantity: number;
        }>;

        if (!cartData || cartData.length === 0) {
            await releaseOrder(dbOrder.id, claim.previousCharge);
            return {
                success: false,
                status: 400,
                error: 'O pedido não possui produtos.',
            };
        }

        const orderItemsForPagarme = [];

        for (const item of cartData) {
            const productRes = await getProductInfo(item.productId);

            if (!productRes.success || !productRes.data) {
                await releaseOrder(dbOrder.id, claim.previousCharge);
                return {
                    success: false,
                    status: 409,
                    error: `Produto não encontrado ou indisponível: ${item.productId}`,
                };
            }

            const product = productRes.data;
            const prices = product.prices as { promo: number; price: number };

            // Pix usa o valor normal `price` (sem acréscimo)
            orderItemsForPagarme.push(
                pagarmeItem(product, prices.price, item.quantity),
            );
        }

        const shippingAmountInCents = Math.round(
            Number(dbOrder.shipping) * 100,
        );

        if (
            !Number.isFinite(shippingAmountInCents) ||
            shippingAmountInCents < 0
        ) {
            await releaseOrder(dbOrder.id, claim.previousCharge);
            return {
                success: false,
                error: 'Valor de frete inválido.',
            };
        }

        const cleanAreaCode = String(customer?.phoneArea ?? '').replace(
            /\D/g,
            '',
        );
        const cleanPhone = String(customer?.phoneNumber ?? '').replace(
            /\D/g,
            '',
        );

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
                // SEGURANÇA: dados do cliente vêm do pedido salvo.
                customer: {
                    name: dbOrder.customerName,
                    email: dbOrder.customerEmail,
                    type: 'individual',
                    document: dbOrder.customerCpf,
                    phones: {
                        mobile_phone: {
                            country_code: '55',
                            area_code: cleanAreaCode,
                            number: cleanPhone,
                        },
                    },
                },
                shipping: {
                    amount: shippingAmountInCents,
                    description: 'Entrega Padrão',
                    recipient_name: dbOrder.customerName,
                    recipient_phone: `${cleanAreaCode}${cleanPhone}`,
                    address: pagarmeAddress(dbOrder.address),
                },
                payments: [
                    {
                        payment_method: 'pix',
                        pix: {
                            expires_in: 3600,
                        },
                    },
                ],
                closed: true,
            }),
        });

        const data = await response.json();

        if (!response.ok || data?.status === 'failed') {
            logPagarmeFailure(
                'Pagar.me recusou o Pix:',
                response.status,
                data,
            );
            await releaseOrder(dbOrder.id, claim.previousCharge);
            return {
                success: false,
                status: response.ok ? 502 : response.status,
                error: pagarmeErrorMessage(data, 'Erro ao gerar pagamento Pix.'),
            };
        }

        const charge = data.charges?.[0];
        const transaction = charge?.last_transaction;

        if (!transaction?.qr_code) {
            logPagarmeFailure(
                'Pagar.me não devolveu o QR Code Pix:',
                response.status,
                data,
            );
            await releaseOrder(dbOrder.id, claim.previousCharge);
            return {
                success: false,
                status: 502,
                error: 'Não foi possível obter o QR Code Pix.',
                data: { gatewayId: data.id, chargeId: charge?.id },
            };
        }

        // Guarda a cobrança nova e cancela um Pix anterior do mesmo pedido,
        // para que só um QR Code fique pagável (evita pagamento em dobro).
        await prisma.order.update({
            where: { id: dbOrder.id },
            data: { pagarmeid: charge.id },
        });
        await cancelCharge(claim.previousCharge, authHeader);

        return {
            success: true,
            data: {
                orderId: dbOrder.id,
                gatewayId: data.id,
                chargeId: charge.id,
                status: data.status,
                chargeStatus: charge.status,
                qrCode: transaction.qr_code,
                qrCodeUrl: transaction.qr_code_url,
                expiresAt: transaction.expires_at,
            },
        };
    } catch (error) {
        console.error('Erro ao processar pagamento Pix:', error);
        await releaseOrder(dbOrder.id, claim.previousCharge);
        return {
            success: false,
            status: 500,
            error: 'Falha na comunicação com o servidor de pagamentos.',
        };
    }
}
