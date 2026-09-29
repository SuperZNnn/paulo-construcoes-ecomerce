import { DeleteExpired } from '@/actions/auth';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import jwt from 'jsonwebtoken';
import AuthoClient from './client';

export default async function ({
    searchParams,
}: {
    searchParams: Promise<{ id?: string; token?: string }>;
}) {
    const secret = process.env.JWT_SECRET;
    if (!secret) redirect('/');

    const { id, token } = await searchParams;

    if (!token || !id) redirect('/sso/register');

    await DeleteExpired();

    const findToken = await prisma.waitingUser.findUnique({
        where: { id, waitToken: token },
    });
    if (!findToken) redirect('/sso/login');

    const jwtToken = jwt.sign(
        { email: findToken.email, id: findToken.id },
        secret,
        {
            expiresIn: '10m',
        },
    );

    return <AuthoClient token={jwtToken} />;
}
