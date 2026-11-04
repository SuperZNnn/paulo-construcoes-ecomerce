import { DeleteExpired } from '@/actions/auth';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { signToken } from '@/lib/tokens';
import ResetPClient from './client';
import bcrypt from 'bcrypt';

export default async function ({
    searchParams,
}: {
    searchParams: Promise<{ email?: string; token?: string; id?: string }>;
}) {
    if (!process.env.JWT_SECRET) redirect('/');

    const { email, token, id } = await searchParams;

    if (!email || !token || !id) redirect('/sso/auth');

    await DeleteExpired();

    // SEGURANÇA: filtra também pelo tipo, para não aceitar tokens de outro fluxo.
    const findToken = await prisma.tokenManager.findUnique({
        where: { id, email, type: 'resetpassword' },
    });
    if (!findToken) redirect('/sso/auth');

    const hashToken = (findToken.data as any)?.token;
    // SEGURANÇA: faltava o await — a Promise era sempre "truthy" e a
    // validação do token nunca falhava aqui.
    const validate =
        typeof hashToken === 'string' &&
        (await bcrypt.compare(token, hashToken));
    if (!validate) redirect('/');

    const jwtToken = signToken(
        { email: findToken.email, id: findToken.id, token },
        'resetpass',
        '10m',
    );

    return <ResetPClient token={jwtToken} />;
}
