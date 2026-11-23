'use server';

import { getAdminAuth } from '@/lib/firebaseAdmin';
import { prisma } from '@/lib/prisma';
import { setFinishRegisterCookie, setSessionToken, signToken } from '@/lib/tokens';
import { rateLimitByIp } from '@/lib/ratelimit';

export async function ValidateFirebaseToken(idToken: string) {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret)
        return {
            success: false,
            status: 500,
            data: {
                code: 'INVALID_SECRET',
                message: 'Secret do jwt não está definida',
            },
        };

    if (
        typeof idToken !== 'string' ||
        !(await rateLimitByIp('firebase', 30, 15 * 60 * 1000))
    )
        return {
            success: false,
            status: 429,
            data: { code: 'TOO_MANY_REQUESTS', message: 'Tente mais tarde' },
        };

    // Configuração do servidor (chave do Firebase Admin). Erro aqui é da
    // configuração, não do cliente: loga o motivo e responde sem quebrar.
    let adminAuth;
    try {
        adminAuth = await getAdminAuth();
    } catch (error) {
        console.error('❌ Login com Google:', (error as Error).message);
        return {
            success: false,
            status: 500,
            data: {
                code: 'FIREBASE_NOT_CONFIGURED',
                message:
                    'Login com Google indisponível no momento. Entre com e-mail e senha.',
            },
        };
    }

    let decodedToken;
    try {
        // SEGURANÇA: checkRevoked = true recusa tokens de contas revogadas.
        decodedToken = await adminAuth.verifyIdToken(idToken, true);
    } catch (error) {
        console.error('Erro ao verificar token do Firebase:', error);
        return {
            success: false,
            status: 401,
            data: {
                code: 'UNAUTHORIZED',
                message: 'Token de autenticação inválido ou expirado',
            },
        };
    }

    const { email, name, picture, email_verified } = decodedToken;

    // SEGURANÇA: antes qualquer provedor que devolvesse um e-mail (mesmo não
    // verificado) logava direto na conta com aquele e-mail → tomada de conta.
    // Também removemos o fallback "@@UI_<uid>" que criava contas sem e-mail.
    if (!email || email_verified !== true) {
        return {
            success: false,
            status: 401,
            data: {
                code: 'EMAIL_NOT_VERIFIED',
                message: 'E-mail não verificado no provedor de login',
            },
        };
    }

    try {
        const findAccount = await prisma.user.findUnique({
            where: { email },
        });
        if (findAccount) {
            // SEGURANÇA: o login social pulava o 2FA da conta.
            if (findAccount.enabledTwoFA) {
                return {
                    success: false,
                    status: 403,
                    data: {
                        code: 'TWOFA_REQUIRED',
                        message: 'Entre com e-mail e senha para usar o 2FA',
                    },
                };
            }

            await setSessionToken({
                email: findAccount.email,
            });

            return {
                success: true,
                status: 200,
                data: {
                    code: 'AUTHORIZED_BY_FIREBASE',
                    name: findAccount.name,
                },
            };
        }

        // O e-mail foi verificado pelo provedor, então um cadastro pendente
        // antigo com esse e-mail pode ser substituído (antes dava erro 500).
        await prisma.waitingUser.deleteMany({ where: { email } });

        const createRegister = await prisma.waitingUser.create({
            data: {
                name: (name ?? email.split('@')[0]).slice(0, 100),
                email,
                password: `FB__${crypto.randomUUID()}`,
                photo: picture,
            },
        });

        // SEGURANÇA: token tipado 'finishregister' (não serve como sessão).
        const jwtToken = signToken(
            { email, id: createRegister.id },
            'finishregister',
            '10m',
        );
        await setFinishRegisterCookie(jwtToken);

        return {
            success: true,
            status: 201,
            data: {
                code: 'NEEDS_FINISH_REGISTER',
            },
        };
    } catch (error) {
        console.error('Erro ao processar login com Firebase:', error);
        return {
            success: false,
            status: 500,
            data: {
                code: 'INTERNAL_SERVER_ERROR',
                message: 'Erro interno ao finalizar o registro',
            },
        };
    }
}
