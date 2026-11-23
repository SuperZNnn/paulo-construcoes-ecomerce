import 'server-only';

const PAGARME_API = 'https://api.pagar.me/core/v5';

/** Status em que a cobrança já não pode mais ser paga / já foi devolvida. */
const FINAL_STATUS = ['canceled', 'refunded', 'pending_refund', 'failed'];

/** Status da última transação que indicam estorno/cancelamento em andamento ou feito. */
const REFUND_TX_STATUS = [
    'refunded',
    'pending_refund',
    'partial_refunded',
    'voided',
    'partial_void',
    'canceled',
];

/** A cobrança já foi (ou está sendo) cancelada/estornada? */
function isRefunded(charge: any) {
    return (
        FINAL_STATUS.includes(charge?.status) ||
        REFUND_TX_STATUS.includes(charge?.last_transaction?.status)
    );
}

export type RefundResult =
    | { ok: true; status: string }
    | { ok: false; message: string };

/**
 * Cancela (não paga) ou estorna (paga) uma cobrança na Pagar.me e CONFERE a
 * resposta. Antes o erro era só logado e o pedido ficava "cancelado" sem o
 * dinheiro ter voltado para o cliente.
 */
export async function refundPagarmeCharge(
    chargeId: string,
): Promise<RefundResult> {
    const secretKey = process.env.PAGARME_SECRET_KEY;
    if (!secretKey) {
        console.error('❌ Estorno: PAGARME_SECRET_KEY não definida.');
        return { ok: false, message: 'Chave da Pagar.me não configurada.' };
    }

    const auth = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;
    const url = `${PAGARME_API}/charges/${encodeURIComponent(chargeId)}`;

    try {
        const res = await fetch(url, {
            method: 'DELETE',
            headers: { Authorization: auth, 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(15_000),
        });
        const data = await res.json().catch(() => null);

        // 2xx = a Pagar.me ACEITOU o cancelamento/estorno. O status pode vir
        // "processing" enquanto o estorno é processado (no cartão leva um
        // tempo) — antes isso virava "erro HTTP 200" e o pedido não era
        // cancelado, mesmo com o dinheiro já devolvido.
        if (res.ok) {
            return { ok: true, status: String(data?.status ?? 'processing') };
        }

        // Pode ter falhado por já estar cancelada/estornada: confere.
        const check = await fetch(url, {
            headers: { Authorization: auth },
            signal: AbortSignal.timeout(15_000),
        });
        const current = await check.json().catch(() => null);
        if (check.ok && isRefunded(current)) {
            return { ok: true, status: String(current.status) };
        }

        const message =
            data?.message ||
            data?.errors?.[0]?.message ||
            (res.status === 401
                ? 'Chave da Pagar.me inválida (confira PAGARME_SECRET_KEY).'
                : res.status === 404
                  ? 'Cobrança não encontrada na Pagar.me (chave de teste x produção?).'
                  : `Pagar.me respondeu HTTP ${res.status}.`);

        console.error(
            '❌ Estorno recusado pela Pagar.me:',
            JSON.stringify({
                chargeId,
                httpStatus: res.status,
                chargeStatus: current?.status ?? data?.status,
                lastTransactionStatus: current?.last_transaction?.status,
                message,
                // Ajuda a achar chave de teste em produção (sem expor a chave).
                keyIsTest: secretKey.includes('test'),
            }),
        );
        return { ok: false, message };
    } catch (err) {
        console.error('❌ Erro de comunicação ao estornar na Pagar.me:', err);
        return {
            ok: false,
            message: 'Não foi possível falar com a Pagar.me. Tente novamente.',
        };
    }
}
