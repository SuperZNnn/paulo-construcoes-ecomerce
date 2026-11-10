// SEGURANÇA: este arquivo era 'use server', o que transformava TODAS as funções
// exportadas (inclusive setSessionToken({ email })) em endpoints públicos.
// Agora é 'server-only': só pode ser importado por código do servidor.
import 'server-only';

import jwt, { SignOptions } from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { prisma } from './prisma';

// SEGURANÇA: todo token agora carrega um "typ" (para que serve) e um "aud"
// (de qual sistema é). Antes todos eram { email } assinados com o mesmo segredo,
// então o cookie 2fa_auth servia como sessão (pulando o 2FA) e um token da loja
// era aceito no Admin (que usa o MESMO JWT_SECRET).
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

    // SEGURANÇA: o JWT de sessão não tinha expiração (valia para sempre,
    // mesmo depois do cookie de 4h sumir). Agora expira junto com o cookie.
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

    // PERFORMANCE: indicador NÃO sensível (sem token) lido pelo Header no
    // navegador. Assim o Header não precisa ler cookies no servidor e as
    // páginas públicas podem ficar em cache (ISR). Quem decide se o usuário
    // está logado de verdade continua sendo o cookie 'session' (httpOnly).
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
