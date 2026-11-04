'use server';

import { gender, Prisma } from '@/generated/prisma/client';
import { sendEmail } from '@/lib/mailer';
import { prisma } from '@/lib/prisma';
import { setSessionToken, signToken, verifyToken } from '@/lib/tokens';
import { RegisterUserEmail } from '@/utils/emailgenerator';
import bcrypt from 'bcrypt';
import { cookies } from 'next/headers';
import { rateLimit, rateLimitByIp } from '@/lib/ratelimit';
import { isValidEmail } from '@/utils/security';
import { isValidCpf } from '@/utils/validators';

export async function getSession() {
    const token = (await cookies()).get('session');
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
        typ: 'session',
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

    return {
        status: 200,
        success: true,
        data: decodeToken.data,
        // SEGURANÇA: removido `raw: token`. Como getSession é uma server action,
        // devolver o cookie aqui expunha o JWT de sessão ao JavaScript da
        // página (anulando o httpOnly — um XSS poderia roubar a sessão).
    };
}

export async function DeleteExpired() {
    await Promise.all([
        prisma.waitingUser.deleteMany({
            where: {
                createdAt: { lt: new Date(Date.now() - 10 * 60 * 1000) },
            },
        }),
        prisma.tokenManager.deleteMany({
            where: {
                createdAt: { lt: new Date(Date.now() - 10 * 60 * 1000) },
                type: {
                    in: ['resetpassword', 'resetpasswordfunc'],
                },
            },
        }),
        prisma.tokenManager.deleteMany({
            where: {
                createdAt: { lt: new Date(Date.now() - 15 * 60 * 1000) },
                type: {
                    in: ['finishfunc', 'pendingemail'],
                },
            },
        }),
        prisma.funcionario.updateMany({
            where: {
                notDate: { lt: new Date(Date.now() - 15 * 60 * 1000) },
            },
            data: {
                notActive: false,
                notDate: null,
            },
        }),
    ]);
}

export async function RegisterWaitUser({
    name,
    email,
    password,
    params,
}: {
    name: string;
    email: string;
    password: string;
    params?: string;
}) {
    await DeleteExpired();

    // SEGURANÇA: validação no servidor (antes só existia no formulário).
    if (
        !isValidEmail(email) ||
        typeof name !== 'string' ||
        name.trim().length < 2 ||
        name.length > 100 ||
        typeof password !== 'string' ||
        password.length < 8 ||
        password.length > 72
    ) {
        return {
            status: 400,
            success: false,
            data: { code: 'INVALID_DATA', message: 'Dados inválidos.' },
        };
    }

    // SEGURANÇA: limita cadastros por IP (evita spam de e-mails pela loja).
    if (!(await rateLimitByIp('register', 5, 60 * 60 * 1000))) {
        return {
            status: 429,
            success: false,
            data: {
                code: 'TOO_MANY_REQUESTS',
                message: 'Muitas tentativas. Tente mais tarde.',
            },
        };
    }

    try {
        const [findUser, findWait] = await Promise.all([
            prisma.user.findUnique({
                where: {
                    email,
                },
            }),

            prisma.waitingUser.findUnique({
                where: {
                    email,
                },
            }),
        ]);

        if (findUser || findWait) {
            return {
                status: 409,
                success: false,
                data: {
                    code: 'EMAIL_ALREADY_EXISTS',
                    message: 'E-mail já cadastrado!',
                },
            };
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const createWait = await prisma.waitingUser.create({
            data: {
                name,
                email,
                password: hashedPassword,
            },
        });

        const sender = await sendEmail({
            message: RegisterUserEmail({
                name,
                token: createWait.waitToken,
                id: createWait.id,
                params,
            }),
            title: 'Continue seu registro! (PAULO CONSTRUÇÕES)',
            to: email,
        });

        if (!sender.success) {
            await prisma.waitingUser.delete({
                where: {
                    id: createWait.id,
                },
            });

            return {
                status: 500,
                success: false,
                data: {
                    code: 'EMAIL_SEND_ERROR',
                    message: 'Erro ao enviar e-mail.',
                },
            };
        }

        return {
            status: 201,
            success: true,
            data: {
                message: 'Cadastro iniciado com sucesso!',
            },
        };
    } catch (err) {
        if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            (err as any).code === 'P2002'
        ) {
            return {
                status: 409,
                success: false,
                data: {
                    code: 'EMAIL_ALREADY_EXISTS',
                    message: 'E-mail já cadastrado!',
                },
            };
        }

        console.error('Erro ao registrar usuário:', err);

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

export async function FinishRegister({
    bday,
    gender,
    cpf,
}: {
    bday: string;
    gender: gender;
    cpf: string;
}) {
    await DeleteExpired();

    const birthDate = new Date(`${bday}`);
    const today = new Date();

    if (isNaN(birthDate.getTime()) || birthDate > today) {
        return {
            success: false,
            status: 400,
            data: {
                code: 'INVALID_DATE',
                message: 'Data inválida',
            },
        };
    }

    const minAgeDate = new Date(
        today.getFullYear() - 7,
        today.getMonth(),
        today.getDate(),
    );

    if (birthDate > minAgeDate) {
        return {
            success: false,
            status: 400,
            data: {
                code: 'NOT_ALLOWED_AGE',
                message: 'Idade mínima de 7 anos não atingida',
            },
        };
    }

    // SEGURANÇA: valida CPF e gênero também no servidor.
    if (
        typeof cpf !== 'string' ||
        !isValidCpf(cpf) ||
        !['male', 'female', 'none'].includes(gender)
    ) {
        return {
            success: false,
            status: 400,
            data: { code: 'INVALID_DATA', message: 'Dados inválidos' },
        };
    }

    const token = (await cookies()).get('toFinished');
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
        typ: 'finishregister',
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

    const tokenData = decodeToken.data as { email: string; id: string };

    const findUser = await prisma.waitingUser.findUnique({
        where: { email: tokenData.email, id: tokenData.id },
    });

    if (!findUser) {
        return {
            success: false,
            status: 404,
            data: {
                code: 'USER_NOT_FOUND',
                message: 'Não foi possível encontrar o registro pendente',
            },
        };
    }

    try {
        await prisma.$transaction(async (tx) => {
            await tx.user.create({
                data: {
                    name: findUser.name,
                    email: findUser.email,
                    password: findUser.password,
                    bday: birthDate,
                    gender,
                    createdAt: findUser.createdAt,
                    cpf,
                },
            });

            await tx.waitingUser.delete({
                where: { email: tokenData.email, id: tokenData.id },
            });
        });
    } catch (error) {
        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002'
        ) {
            return {
                success: false,
                status: 409,
                data: {
                    code: 'EMAIL_ALREADY_EXISTS',
                    message: 'E-mail já está em uso',
                },
            };
        }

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
    cookieStore.delete('toFinished');

    await setSessionToken({ email: findUser.email });

    return {
        success: true,
        status: 200,
        data: {
            message: 'Registro concluído com sucesso',
        },
    };
}

export async function CancelRegister({
    onlySession,
}: {
    onlySession?: boolean;
}) {
    await DeleteExpired();

    const cookieStore = await cookies();

    const token = cookieStore.get('toFinished');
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
            typ: 'finishregister',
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

        const tokenData = decodeToken.data as { email: string; id: string };

        await prisma.waitingUser.delete({
            where: { email: tokenData.email, id: tokenData.id },
        });
    }

    cookieStore.delete('toFinished');

    return {
        success: true,
        status: 200,
    };
}

export async function DestroySession() {
    (await cookies()).delete('session');

    return {
        success: true,
        status: 200,
    };
}

export async function TryLogin({
    email,
    password,
}: {
    email: string;
    password: string;
}) {
    await DeleteExpired();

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

    if (typeof email !== 'string' || typeof password !== 'string')
        return {
            success: false,
            status: 400,
            data: { code: 'INVALID_DATA', message: 'Dados inválidos' },
        };

    // SEGURANÇA: antes não havia limite de tentativas (força bruta de senha).
    // 10 tentativas por e-mail e 30 por IP a cada 15 minutos.
    const [byEmail, byIp] = await Promise.all([
        rateLimit(`login:${email.toLowerCase()}`, 10, 15 * 60 * 1000),
        rateLimitByIp('login', 30, 15 * 60 * 1000),
    ]);
    if (!byEmail || !byIp)
        return {
            success: false,
            status: 429,
            data: {
                code: 'TOO_MANY_REQUESTS',
                message: 'Muitas tentativas. Tente novamente mais tarde.',
            },
        };

    try {
        const findWait = await prisma.waitingUser.findUnique({
            where: { email },
        });

        if (findWait) {
            const compareWait = await bcrypt.compare(
                password,
                findWait.password,
            );

            if (!compareWait) {
                return {
                    success: false,
                    status: 401,
                    data: {
                        code: 'INVALID_CREDENTIALS',
                        message: 'E-mail ou senha incorretos',
                    },
                };
            }

            return {
                success: false,
                status: 403,
                data: {
                    code: 'NOT_AUTHORIZED_YET',
                    message:
                        'Verifique seu e-mail e conclua o registro para acessar!',
                },
            };
        }

        const findUser = await prisma.user.findUnique({
            where: { email },
        });

        if (!findUser || !findUser.password) {
            return {
                success: false,
                status: 401,
                data: {
                    code: 'INVALID_CREDENTIALS',
                    message: 'E-mail ou senha incorretos',
                },
            };
        }

        const compare = await bcrypt.compare(password, findUser.password);

        if (!compare) {
            return {
                success: false,
                status: 401,
                data: {
                    code: 'INVALID_CREDENTIALS',
                    message: 'E-mail ou senha incorretos',
                },
            };
        }

        if (findUser.enabledTwoFA) {
            // SEGURANÇA: token do tipo '2fa' — não é mais aceito como sessão
            // (antes bastava copiar o cookie 2fa_auth para "session").
            const jwtSession = signToken(
                { email: findUser.email },
                '2fa',
                '5m',
            );

            (await cookies()).set({
                name: '2fa_auth',
                value: jwtSession,
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 5,
            });

            return {
                success: true,
                status: 200,
                data: {
                    code: 'REDIRECT_2FA',
                },
            };
        }

        await setSessionToken({
            email: findUser.email,
        });

        return {
            success: true,
            status: 200,
            data: {
                name: findUser.name,
            },
        };
    } catch (error) {
        return {
            success: false,
            status: 500,
            data: {
                code: 'INTERNAL_SERVER_ERROR',
                message: 'Erro interno ao realizar o login',
            },
        };
    }
}
