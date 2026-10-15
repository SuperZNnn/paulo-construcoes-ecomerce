import { DeleteExpired } from '@/actions/auth';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import jwt from 'jsonwebtoken';
import ResetPClient from './client';
import bcrypt from 'bcrypt';

export default async function ({
    searchParams,
}: {
    searchParams: Promise<{ email?: string; token?: string; id?: string }>;
}) {
    const secret = process.env.JWT_SECRET;
    if (!secret) redirect('/');

    const { email, token, id } = await searchParams;

    if (!email || !token || !id) redirect('/sso/auth');

    await DeleteExpired();

    const findToken = await prisma.tokenManager.findUnique({
        where: { id, email },
    });
    if (!findToken) redirect('/sso/auth');

    const hashToken = (findToken.data as any).token;
    const validate = bcrypt.compare(token, hashToken);
    if (!validate) redirect('/');

    const jwtToken = jwt.sign(
        { email: findToken.email, id: findToken.id, token },
        secret,
        {
            expiresIn: '10m',
        },
    );

    return <ResetPClient token={jwtToken} />;
}
