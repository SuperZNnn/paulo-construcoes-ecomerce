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
        where: { id, notActive: true },
    });
    if (!findMaster) redirect('/');

    return <MonitNotificationClient holderId={id} />;
}
