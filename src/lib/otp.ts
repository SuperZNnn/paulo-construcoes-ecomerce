// SEGURANÇA: substitui o antigo src/actions/2fa.ts.
// Problemas do antigo AuthorizeLogin(code, user?):
//  - era uma server action pública que aceitava um objeto `user` vindo do
//    navegador (com TwoFAToken escolhido pelo atacante), e zerava o bloqueio
//    de qualquer funcionário pelo e-mail;
//  - quando recebia `user`, não checava o bloqueio nem contava tentativas
//    erradas → força bruta ilimitada do código de 6 dígitos.
// Agora é server-only, busca o funcionário no banco e SEMPRE aplica o bloqueio.
import 'server-only';

import { prisma } from './prisma';
import { verify } from 'otplib';

const MAX_ATTEMPTS = 5;
const LOCKOUT_TIME_MINUTES = 15;

export async function verifyFuncionarioOtp(funcionarioId: string, code: string) {
    const cleanCode = typeof code === 'string' ? code.replace(/\s/g, '') : '';
    if (!/^\d{6}$/.test(cleanCode))
        return { status: 400, success: false, message: 'Código inválido.' };

    const func = await prisma.funcionario.findUnique({
        where: { id: funcionarioId },
    });
    if (!func || !func.TwoFAToken)
        return {
            status: 404,
            success: false,
            message: 'Usuário não encontrado.',
        };

    if (func.lockoutUntil && func.lockoutUntil > new Date()) {
        const minutesLeft = Math.ceil(
            (func.lockoutUntil.getTime() - Date.now()) / 60000,
        );
        return {
            status: 429,
            success: false,
            message: `Muitas tentativas incorretas. Tente novamente em ${minutesLeft} minutos.`,
        };
    }

    const result = await verify({ token: cleanCode, secret: func.TwoFAToken });

    if (result.valid) {
        await prisma.funcionario.update({
            where: { id: func.id },
            data: { failedAttempts: 0, lockoutUntil: null },
        });
        return { success: true, status: 200 };
    }

    const newAttempts = func.failedAttempts + 1;
    const locked = newAttempts >= MAX_ATTEMPTS;

    await prisma.funcionario.update({
        where: { id: func.id },
        data: {
            failedAttempts: locked ? 0 : newAttempts,
            lockoutUntil: locked
                ? new Date(Date.now() + LOCKOUT_TIME_MINUTES * 60 * 1000)
                : null,
        },
    });

    if (locked)
        return {
            status: 429,
            success: false,
            message: `Conta bloqueada temporariamente por excesso de tentativas. Tente novamente em ${LOCKOUT_TIME_MINUTES} minutos.`,
        };

    return {
        status: 401,
        success: false,
        message: `Código incorreto. Tentativa ${newAttempts} de ${MAX_ATTEMPTS}.`,
    };
}
