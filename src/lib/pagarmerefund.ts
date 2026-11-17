import 'server-only';

const PAGARME_API = 'https://api.pagar.me/core/v5';

/** Status em que a cobrança já não pode mais ser paga / já foi devolvida. */
const FINAL_STATUS = ['canceled', 'refunded', 'pending_refund', 'failed'];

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

        if (res.ok && FINAL_STATUS.includes(data?.status)) {
            return { ok: true, status: data.status };
        }

        // Pode ter falhado por já estar cancelada/estornada: confere.
        const check = await fetch(url, {
            headers: { Authorization: auth },
            signal: AbortSignal.timeout(15_000),
        });
        const current = await check.json().catch(() => null);
        if (check.ok && FINAL_STATUS.includes(current?.status)) {
            return { ok: true, status: current.status };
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
