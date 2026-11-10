import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import MonitNotificationClient from './client';

// SEO: página privada, não deve aparecer no Google.
export const metadata: Metadata = {
    title: 'Notificações',
    robots: { index: false, follow: false },
};

export default async function ({
    searchParams,
}: {
    searchParams: Promise<{ id?: string }>;
}) {
    const { id } = await searchParams;
    if (!id) redirect('/');

    const findMaster = await prisma.funcionario.findUnique({
        // Link válido por 15 min (antes dependia do DeleteExpired do layout).
        where: {
            id,
            notActive: true,
            notDate: { gte: new Date(Date.now() - 15 * 60 * 1000) },
        },
    });
    if (!findMaster) redirect('/');

    return <MonitNotificationClient holderId={id} />;
}
