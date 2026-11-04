// SEGURANÇA: SendPendingOrderNot saiu de src/actions/notifications.ts
// ('use server'), onde qualquer pessoa podia disparar push para os admins com
// título/texto arbitrários (phishing). Agora só o servidor chama.
import 'server-only';

import { prisma } from './prisma';
import webpush from 'web-push';

webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
);

export type PushSubscriptionJSON = {
    endpoint: string;
    expirationTime?: number | null;
    keys: { p256dh: string; auth: string };
};

/**
 * SEGURANÇA: a inscrição de push vinha como `any` do navegador e era salva no
 * banco como veio (JSON gigante, endpoint http qualquer...). Agora só aceita
 * o formato esperado e endpoint https.
 */
export function parseSubscription(value: unknown): PushSubscriptionJSON | null {
    if (!value || typeof value !== 'object') return null;
    const v = value as Record<string, any>;

    if (
        typeof v.endpoint !== 'string' ||
        v.endpoint.length > 1000 ||
        !v.endpoint.startsWith('https://')
    )
        return null;
    if (
        !v.keys ||
        typeof v.keys.p256dh !== 'string' ||
        typeof v.keys.auth !== 'string' ||
        v.keys.p256dh.length > 200 ||
        v.keys.auth.length > 100
    )
        return null;

    return {
        endpoint: v.endpoint,
        expirationTime:
            typeof v.expirationTime === 'number' ? v.expirationTime : null,
        keys: { p256dh: v.keys.p256dh, auth: v.keys.auth },
    };
}

export async function SendPendingOrderNot({
    orderId,
    message,
    body,
}: {
    orderId: string;
    message?: string;
    body?: string;
}) {
    try {
        const order = await prisma.order.findUnique({
            where: { id: orderId },
        });
        if (!order) return { status: 404, success: false };

        const allSchedules = await prisma.config.findUnique({
            where: { secret: process.env.BD_SECRET! },
        });
        if (!allSchedules) {
            return { status: 500, success: false };
        }

        const notify = (allSchedules.adminNotf as any[]) || [];
        const validSubscriptions: any[] = [];
        let hasChanges = false;

        await Promise.allSettled(
            notify.map(async (notif) => {
                try {
                    const payload = JSON.stringify({
                        title: message ?? `Novo pedido!`,
                        body:
                            body ??
                            `Pedido de Id ${orderId} necessita de analise`,
                        url: `${process.env.NEXT_PUBLIC_ADMIN_URL}/dashboard/a/pedidos_ver?order=${encodeURIComponent(orderId)}`,
                    });
                    await webpush.sendNotification(
                        notif as unknown as webpush.PushSubscription,
                        payload,
                    );

                    validSubscriptions.push(notif);
                } catch (err: any) {
                    console.error(
                        `Erro ao enviar notificação para endpoint:`,
                        err?.endpoint,
                    );

                    if (err.statusCode === 410 || err.statusCode === 404) {
                        hasChanges = true;
                    } else {
                        validSubscriptions.push(notif);
                    }
                }
            }),
        );

        if (hasChanges) {
            await prisma.config.update({
                where: { secret: process.env.BD_SECRET! },
                data: { adminNotf: validSubscriptions },
            });
        }

        return {
            status: 200,
            success: true,
        };
    } catch {
        return {
            status: 500,
            success: false,
        };
    }
}
