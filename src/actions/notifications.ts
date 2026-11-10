'use server';

import { prisma } from '@/lib/prisma';
import { verifyFuncionarioOtp } from '@/lib/otp';
import { parseSubscription } from '@/lib/pushnotifications';
import { rateLimitByIp } from '@/lib/ratelimit';

// SEGURANÇA: SendPendingOrderNot foi movido para src/lib/pushnotifications.ts
// (server-only) para não ser mais chamável pelo navegador.

const MAX_SUBSCRIPTIONS = 20;

export async function ScheduleAdminNotification({
    subscription,
    otp,
    holderId,
}: {
    subscription: any;
    otp: string;
    holderId: string;
}) {
    try {
        const sub = parseSubscription(subscription);
        if (!sub || typeof holderId !== 'string') {
            return { status: 400, success: false };
        }

        // SEGURANÇA: limite extra por IP além do bloqueio da conta.
        if (!(await rateLimitByIp('admin-notif', 10, 15 * 60 * 1000)))
            return { status: 429, success: false };

        const findHolder = await prisma.funcionario.findUnique({
            where: {
                id: holderId,
                notActive: true,
                notDate: { gte: new Date(Date.now() - 15 * 60 * 1000) },
            },
        });
        if (!findHolder) return { status: 401, success: false };

        // SEGURANÇA: agora com bloqueio após 5 erros (antes era ilimitado).
        const authorize = await verifyFuncionarioOtp(findHolder.id, otp);
        if (!authorize.success) return authorize;

        const allSchedules = await prisma.config.findUnique({
            where: { secret: process.env.BD_SECRET! },
        });
        if (!allSchedules) {
            return { status: 500, success: false };
        }

        const notifs = (allSchedules.adminNotf as any[]) || [];

        // Evita duplicatas checando se o endpoint já existe na lista
        const exists = notifs.some((n) => n.endpoint === sub.endpoint);
        const newNotifs = exists ? notifs : [...notifs, sub];

        await prisma.config.update({
            where: { secret: process.env.BD_SECRET! },
            data: { adminNotf: newNotifs },
        });

        return {
            status: 200,
            success: true,
        };
    } catch (err) {
        return {
            status: 500,
            success: false,
        };
    }
}

export async function ScheduleOrderNot({
    subscription,
    order,
    cancelKey,
}: {
    subscription: any;
    order: string;
    cancelKey: string;
}) {
    try {
        const sub = parseSubscription(subscription);
        if (!sub || typeof order !== 'string' || typeof cancelKey !== 'string')
            return { status: 400, success: false };

        // SEGURANÇA: antes bastava o ID do pedido para se inscrever e receber
        // as atualizações dele. Agora exige a chave do pedido.
        const findOrder = await prisma.order.findUnique({
            where: { id: order, cancelKey },
        });
        if (!findOrder)
            return {
                status: 404,
                success: false,
            };

        const notifs = (findOrder.notifications as any[]) || [];

        const exists = notifs.some((n) => n.endpoint === sub.endpoint);
        if (!exists && notifs.length >= MAX_SUBSCRIPTIONS)
            return { status: 409, success: false };

        const newNotifs = exists ? notifs : [...notifs, sub];

        await prisma.order.update({
            where: { id: order },
            data: { notifications: newNotifs },
        });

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
