'use server';

import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { prisma } from './prisma';

export const verifyToken = async ({ token }: { token: string }) => {
    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret)
        return {
            success: false,
            data: {
                code: 'INVALID_SECRET',
                message: 'Secret do jwt não está definida',
            },
        };

    let user;
    try {
        user = jwt.verify(token, jwtSecret);
    } catch {
        return {
            success: false,
            data: {
                code: 'INVALID_SECRET',
                message: 'Secret do jwt não está definida',
            },
        };
    }

    return { success: true, data: user };
};

export async function setFinishRegisterCookie(token: string) {
    const cookieStore = await cookies();
    cookieStore.set({
        name: 'toFinished',
        value: token,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 10,
    });

    return { success: true };
}
export async function setResetPasswordCookie(token: string) {
    const cookieStore = await cookies();
    cookieStore.set({
        name: 'resetPass',
        value: token,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 10,
    });

    return { success: true };
}

export async function setSessionToken({ email }: { email: string }) {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret)
        return {
            status: 500,
            success: false,
            data: {
                code: 'INVALID_SECRET',
                message: 'Secret do jwt não está definida',
            },
        };

    const cookieStore = await cookies();

    const jwtSession = jwt.sign({ email }, jwtSecret);
    cookieStore.set({
        name: 'session',
        value: jwtSession,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        expires: new Date('9999-12-31T23:59:59.999Z'),
    });

    cookieStore.delete('cart');
}

export async function validateSession() {
    const cookiesStore = await cookies();

    const sessionCookie = cookiesStore.get('session');

    if (!sessionCookie) {
        return false;
    }

    const verifyJwt = await verifyToken({ token: sessionCookie.value });
    if (!verifyJwt.success) {
        cookiesStore.delete('session');
        return false;
    }

    const jwtUser = verifyJwt.data as { email: string };
    const findUser = await prisma.user.findUnique({
        where: { email: jwtUser.email },
    });
    if (!findUser) {
        cookiesStore.delete('session');
        return false;
    }

    return true;
}
