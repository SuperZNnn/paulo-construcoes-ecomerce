'use server';

import { adminAuth } from '@/lib/firebaseAdmin';
import { prisma } from '@/lib/prisma';
import { setFinishRegisterCookie, setSessionToken } from '@/lib/tokens';
import jwt from 'jsonwebtoken';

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
    let decodedToken;
    try {
        decodedToken = await adminAuth.verifyIdToken(idToken);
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

    const { email, name, picture, uid } = decodedToken;

    try {
        const findAccount = await prisma.user.findUnique({
            where: { email: email ?? `@@UI_${uid}` },
        });
        if (findAccount) {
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

        const createRegister = await prisma.waitingUser.create({
            data: {
                name,
                email: email ?? `@@UI_${uid}`,
                password: `FB__${crypto.randomUUID()}`,
                photo: picture,
            },
        });

        const jwtToken = jwt.sign(
            { email: email, id: createRegister.id },
            jwtSecret,
            {
                expiresIn: '10m',
            },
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
