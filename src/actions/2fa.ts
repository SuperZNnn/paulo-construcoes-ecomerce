'use server';

import { Funcionario } from '@/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { setSessionToken, verifyToken } from '@/lib/tokens';
import { cookies } from 'next/headers';
import { verify } from 'otplib';

const MAX_ATTEMPTS = 5;
const LOCKOUT_TIME_MINUTES = 15;

export async function AuthorizeLogin(code: string, user?: Funcionario) {
    if (code.length === 0)
        return {
            status: 400,
            success: false,
            message: 'Código inválido.',
        };

    let func: Funcionario
    let tokenData: { email: string } | undefined = undefined
    const cookieStore = await cookies();
    
    if (!user) {
        const session = cookieStore.get('2fa_auth');
        if (!session)
            return {
                status: 401,
                success: false,
                message: 'Sessão expirada.',
            };

        const verifySession = await verifyToken({ token: session.value });
        if (!verifySession.success)
            return {
                status: 401,
                success: false,
                message: 'Sessão inválida.',
            };
        
        tokenData = verifySession.data as { email: string };

        const funcionario = await prisma.funcionario.findUnique({
            where: { email: tokenData.email },
        });

        if (!funcionario || !funcionario.TwoFAToken)
            return {
                status: 404,
                success: false,
                message: 'Usuário não encontrado.',
            };

        if (funcionario.lockoutUntil && funcionario.lockoutUntil > new Date()) {
            const minutesLeft = Math.ceil((funcionario.lockoutUntil.getTime() - new Date().getTime()) / 60000);
            return {
                status: 429,
                success: false,
                message: `Muitas tentativas incorretas. Tente novamente em ${minutesLeft} minutos.`,
            };
        }

        func = funcionario
    }
    else {
        func = user
    }

    const result = await verify({
        token: code,
        secret: func.TwoFAToken!,
    });

    if (result.valid) {
        await prisma.funcionario.update({
            where: { email: func.email! },
            data: {
                failedAttempts: 0,
                lockoutUntil: null,
            },
        });

        if (tokenData) {
            cookieStore.delete('2fa_auth');

            await setSessionToken({
                email: func.email!,
            });
        }

        return {
            success: true,
            status: 200,
        };
    }

    const newAttempts = func.failedAttempts + 1;
    let lockoutDate: Date | null = null;

    if (newAttempts >= MAX_ATTEMPTS) {
        lockoutDate = new Date(Date.now() + LOCKOUT_TIME_MINUTES * 60 * 1000);
    }

    if (tokenData) {
        await prisma.funcionario.update({
            where: { email: tokenData.email },
            data: {
                failedAttempts: newAttempts,
                lockoutUntil: lockoutDate,
            },
        });
    }

    if (newAttempts >= MAX_ATTEMPTS) {
        return {
            status: 429,
            success: false,
            message: `Conta bloqueada temporariamente por excesso de tentativas. Tente novamente em ${LOCKOUT_TIME_MINUTES} minutos.`,
        };
    }

    return {
        status: 401,
        success: false,
        message: `Código incorreto. Tentativa ${newAttempts} de ${MAX_ATTEMPTS}.`,
    };
}