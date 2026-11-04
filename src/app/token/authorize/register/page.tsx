import { DeleteExpired } from '@/actions/auth';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { signToken } from '@/lib/tokens';
import AuthoClient from './client';

export default async function ({
    searchParams,
}: {
    searchParams: Promise<{ id?: string; token?: string }>;
}) {
    if (!process.env.JWT_SECRET) redirect('/');

    const { id, token } = await searchParams;

    if (!token || !id) redirect('/sso/register');

    await DeleteExpired();

    const findToken = await prisma.waitingUser.findUnique({
        where: { id, waitToken: token },
    });
    if (!findToken) redirect('/sso/login');

    // SEGURANÇA: token tipado ('finishregister'), não serve como sessão.
    const jwtToken = signToken(
        { email: findToken.email, id: findToken.id },
        'finishregister',
        '10m',
    );

    return <AuthoClient token={jwtToken} />;
}
