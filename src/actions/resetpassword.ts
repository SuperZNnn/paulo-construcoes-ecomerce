'use server';

import { prisma } from '@/lib/prisma';
import { DeleteExpired } from '@/lib/cleanup';
import bcrypt from 'bcrypt';
import { sendEmail } from '@/lib/mailer';
import { gerarStringUrlFriendly } from '@/utils/conveters';
import { ResetPasswordEmail } from '@/utils/emailgenerator';
import { cookies } from 'next/headers';
import { setSessionToken, verifyToken } from '@/lib/tokens';
import { rateLimit, rateLimitByIp } from '@/lib/ratelimit';
import { isValidEmail } from '@/utils/security';

export async function SendResetPassword({
    email,
    params,
}: {
    email: string;
    params?: string;
}) {
    await DeleteExpired();

    if (!isValidEmail(email)) return { success: true, status: 200 };

    // SEGURANÇA: limita pedidos de reset (evita spam de e-mails).
    const [byEmail, byIp] = await Promise.all([
        rateLimit(`reset:${email.toLowerCase()}`, 3, 60 * 60 * 1000),
        rateLimitByIp('reset', 10, 60 * 60 * 1000),
    ]);
    if (!byEmail || !byIp) return { success: true, status: 200 };

    try {
        const findEmail = await prisma.user.findUnique({
            where: { email },
        });
        if (!findEmail) {
            return {
                success: true,
                status: 200,
            };
        }

        const findToken = await prisma.tokenManager.findFirst({
            where: { email, type: 'resetpassword' },
        });
        if (findToken) {
            return {
                success: true,
                status: 200,
            };
        }

        const token = gerarStringUrlFriendly(20);
        const hashedToken = await bcrypt.hash(token, 10);

        const created = await prisma.tokenManager.create({
            data: {
                type: 'resetpassword',
                email,
                data: {
                    token: hashedToken,
                },
            },
        });

        const send = await sendEmail({
            message: ResetPasswordEmail({
                name: findEmail.name,
                token,
                email,
                id: created.id,
                params,
            }),
            title: 'Redefina sua senha (PAULO CONSTRUÇÕES)',
            to: email,
        });
        if (!send.success)
            return {
                status: 500,
                success: false,
                data: {
                    code: 'EMAIL_SEND_ERROR',
                    message: 'Erro ao enviar e-mail.',
                },
            };

        return {
            status: 200,
            success: true,
        };
    } catch {
        return {
            status: 500,
            success: false,
            data: {
                code: 'INTERNAL_SERVER_ERROR',
                message: 'Ocorreu um erro interno no servidor.',
            },
        };
    }
}

export async function ResetPassword({ password }: { password: string }) {
    await DeleteExpired();

    // SEGURANÇA: regra mínima de senha no servidor.
    if (
        typeof password !== 'string' ||
        password.length < 8 ||
        password.length > 72
    )
        return {
            success: false,
            status: 400,
            data: { code: 'INVALID_PASSWORD', message: 'Senha inválida' },
        };

    const token = (await cookies()).get('resetPass');
    if (!token)
        return {
            success: false,
            status: 401,
            data: {
                code: 'INVALID_TOKEN',
                message: 'Token inválido ou expirado',
            },
        };

    const decodeToken = await verifyToken({
        token: token.value,
        typ: 'resetpass',
    });
    if (!decodeToken.success) {
        return {
            success: false,
            status: 401,
            data: {
                code: 'INVALID_TOKEN',
                message: 'Token inválido ou expirado',
            },
        };
    }

    const tokenData = decodeToken.data as {
        email: string;
        id: string;
        token: string;
    };

    const findToken = await prisma.tokenManager.findUnique({
        where: {
            email: tokenData.email,
            id: tokenData.id,
            type: 'resetpassword',
        },
    });
    if (!findToken) {
        return {
            success: false,
            status: 404,
            data: {
                code: 'USER_NOT_FOUND',
                message: 'Não foi possível encontrar o token pendente',
            },
        };
    }
    const findTokenData = findToken.data as { token: string };

    const compare = await bcrypt.compare(tokenData.token, findTokenData.token);
    if (!compare) {
        return {
            success: false,
            status: 404,
            data: {
                code: 'USER_NOT_FOUND',
                message: 'Não foi possível encontrar o token pendente',
            },
        };
    }

    const findUser = await prisma.user.findUnique({
        where: { email: findToken.email! },
    });
    if (!findUser) {
        return {
            success: false,
            status: 404,
            data: {
                code: 'USER_NOT_FOUND',
                message: 'Não foi possível encontrar o token pendente',
            },
        };
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    try {
        await prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { email: findToken.email! },
                data: { password: hashedPassword },
            });

            await tx.tokenManager.delete({
                where: {
                    email: tokenData.email,
                    id: tokenData.id,
                    type: 'resetpassword',
                },
            });
        });
    } catch {
        return {
            success: false,
            status: 500,
            data: {
                code: 'INTERNAL_SERVER_ERROR',
                message: 'Erro interno ao finalizar o registro',
            },
        };
    }

    const cookieStore = await cookies();
    cookieStore.delete('resetPass');

    await setSessionToken({
        email: findUser.email,
    });

    return {
        success: true,
        status: 200,
        data: {
            message: 'Senha alterada com sucesso',
        },
    };
}

export async function CancelResetPass({
    onlySession,
}: {
    onlySession?: boolean;
}) {
    await DeleteExpired();

    const cookieStore = await cookies();

    const token = cookieStore.get('resetPass');
    if (!token)
        return {
            success: false,
            status: 401,
            data: {
                code: 'INVALID_TOKEN',
                message: 'Token inválido ou expirado',
            },
        };

    if (!onlySession) {
        const decodeToken = await verifyToken({
            token: token.value,
            typ: 'resetpass',
        });
        if (!decodeToken.success) {
            return {
                success: false,
                status: 401,
                data: {
                    code: 'INVALID_TOKEN',
                    message: 'Token inválido ou expirado',
                },
            };
        }

        const tokenData = decodeToken.data as {
            email: string;
            id: string;
            token: string;
        };

        await prisma.tokenManager.delete({
            where: {
                email: tokenData.email,
                id: tokenData.id,
                type: 'resetpassword',
            },
        });
    }

    cookieStore.delete('resetPass');

    return {
        success: true,
        status: 200,
    };
}
