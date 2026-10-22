'use server'

import { prisma } from '@/lib/prisma';
import webpush from 'web-push'
import { AuthorizeLogin } from './2fa';

webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
);

export async function ScheduleAdminNotification ({
    subscription,
    otp,
    holderId
}: {
    subscription: any,
    otp: string;
    holderId: string
}) {
    try {
        if (!subscription) {
            return { status: 400, success: false }
        }

        const findHolder = await prisma.funcionario.findUnique({
            where: { id: holderId, notActive: true }
        })
        if (!findHolder) return { status: 401, success: false }

        const authorize = await AuthorizeLogin(otp, findHolder)
        if (!authorize.success) return authorize

        const allSchedules = await prisma.config.findUnique({
            where: { secret: process.env.BD_SECRET! }
        })
        if (!allSchedules) { return { status: 500, success: false } }

        const notifs = (allSchedules.adminNotf as any[]) || []

        // Evita duplicatas checando se o endpoint já existe na lista
        const exists = notifs.some(n => n.endpoint === subscription.endpoint)
        const newNotifs = exists ? notifs : [...notifs, subscription]

        await prisma.config.update({
            where: { secret: process.env.BD_SECRET! },
            data: { adminNotf: newNotifs }
        })

        return {
            status: 200,
            success: true
        }
    }
    catch (err){
        return {
            status: 500,
            success: false
        }
    }
}

export async function SendPendingOrderNot ({ orderId, message, body }: { orderId: string; message?: string; body?: string }) {
    try {
        const order = await prisma.order.findUnique({
            where: { id: orderId }
        })
        if (!order) return { status: 404, success: false }

        const allSchedules = await prisma.config.findUnique({
            where: { secret: process.env.BD_SECRET! }
        })
        if (!allSchedules) { return { status: 500, success: false } }

        const notify = (allSchedules.adminNotf as any[]) || []
        const validSubscriptions: any[] = []
        let hasChanges = false

        await Promise.allSettled(
            notify.map(async (notif) => {
                try {
                    const payload = JSON.stringify({
                        title: message??`Novo pedido!`,
                        body: body??`Pedido de Id ${orderId} necessita de analise`,
                        url: `${process.env.NEXT_PUBLIC_ADMIN_URL}/dashboard/a/pedidos_ver?order=${orderId}`
                    })
                    await webpush.sendNotification(
                        notif as unknown as webpush.PushSubscription,
                        payload
                    )

                    validSubscriptions.push(notif)
                } 
                catch (err: any) {
                    console.error(`Erro ao enviar notificação para endpoint:`, err?.endpoint);
                    
                    if (err.statusCode === 410 || err.statusCode === 404) {
                        hasChanges = true
                    } else {
                        validSubscriptions.push(notif)
                    }
                }
            })
        )

        if (hasChanges) {
            await prisma.config.update({
                where: { secret: process.env.BD_SECRET! },
                data: { adminNotf: validSubscriptions }
            })
        }

        return {
            status: 200,
            success: true
        }
    }
    catch {
        return {
            status: 500,
            success: false
        }
    }
}