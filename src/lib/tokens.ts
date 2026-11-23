// server-only: estas funções gravam cookies de sessão e não podem virar endpoints.
import 'server-only';

import jwt, { SignOptions } from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { prisma } from './prisma';

// Todo token carrega "typ" (para que serve) e "aud" (de qual sistema é): um
// token de 2FA não vale como sessão, e um token da loja não vale no Admin
// (que usa o mesmo JWT_SECRET).
export type TokenType =
    | 'session'
    | '2fa'
    | 'cart'
    | 'finishregister'
    | 'resetpass';

const AUDIENCE = 'pc-loja';
const ISSUER = 'pauloconstrucoes';

export const SESSION_MAX_AGE = 4 * 60 * 60; // 4h, igual ao cookie

export function signToken(
    payload: Record<string, unknown>,
    typ: TokenType,
    expiresIn: SignOptions['expiresIn'],
) {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) throw new Error('JWT_SECRET não definida');

    return jwt.sign({ ...payload, typ }, jwtSecret, {
        algorithm: 'HS256',
        audience: AUDIENCE,
        issuer: ISSUER,
        expiresIn,
    });
}

export const verifyToken = async ({
    token,
    typ,
}: {
    token: string;
    typ: TokenType;
}) => {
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
        // SEGURANÇA: fixa o algoritmo e exige audience/issuer da loja.
        user = jwt.verify(token, jwtSecret, {
            algorithms: ['HS256'],
            audience: AUDIENCE,
            issuer: ISSUER,
        }) as jwt.JwtPayload;
    } catch {
        return {
            success: false,
            data: {
                code: 'INVALID_TOKEN',
                message: 'Token inválido ou expirado',
            },
        };
    }

    // SEGURANÇA: rejeita token de outro tipo (ex.: 2fa_auth usado como sessão).
    if (user.typ !== typ)
        return {
            success: false,
            data: {
                code: 'INVALID_TOKEN',
                message: 'Token inválido ou expirado',
            },
        };

    return { success: true, data: user };
};

export async function setFinishRegisterCookie(token: string) {
    const cookieStore = await cookies();
    cookieStore.set({
        name: 'toFinished',
        value: token,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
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
        sameSite: 'lax',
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

    // O JWT de sessão expira junto com o cookie.
    const jwtSession = signToken({ email }, 'session', SESSION_MAX_AGE);
    cookieStore.set({
        name: 'session',
        value: jwtSession,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: SESSION_MAX_AGE,
    });

    // Indicador NÃO sensível (sem token) lido pelo Header no navegador, para as
    // páginas públicas poderem ficar em cache (ISR). Quem decide se o usuário está
    // logado de verdade é o cookie 'session' (httpOnly).
    cookieStore.set({
        name: LOGGED_IN_COOKIE,
        value: '1',
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: SESSION_MAX_AGE,
    });

    cookieStore.delete('cart');
}

/** Ver setSessionToken. Mesmo nome usado em components/Header/clientside.tsx. */
export const LOGGED_IN_COOKIE = 'logged_in';

/** Apaga a sessão e o indicador de login. */
export async function clearSessionCookies() {
    const cookieStore = await cookies();
    cookieStore.delete('session');
    cookieStore.delete(LOGGED_IN_COOKIE);
}

export async function validateSession() {
    const cookiesStore = await cookies();

    const sessionCookie = cookiesStore.get('session');

    if (!sessionCookie) {
        return false;
    }

    const verifyJwt = await verifyToken({
        token: sessionCookie.value,
        typ: 'session',
    });
    if (!verifyJwt.success) {
        await clearSessionCookies();
        return false;
    }

    const jwtUser = verifyJwt.data as { email: string };
    const findUser = await prisma.user.findUnique({
        where: { email: jwtUser.email },
    });
    if (!findUser) {
        await clearSessionCookies();
        return false;
    }

    return true;
}
