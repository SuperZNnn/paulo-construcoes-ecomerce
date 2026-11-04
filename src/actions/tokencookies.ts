'use server';

import {
    setFinishRegisterCookie,
    setResetPasswordCookie,
    verifyToken,
} from '@/lib/tokens';

// SEGURANÇA: antes os componentes cliente chamavam setFinishRegisterCookie /
// setResetPasswordCookie direto de lib/tokens ('use server'), gravando no cookie
// QUALQUER valor enviado. Agora só aceitamos um token válido do tipo certo.

export async function StoreFinishRegisterToken(token: string) {
    if (typeof token !== 'string') return { success: false };

    const check = await verifyToken({ token, typ: 'finishregister' });
    if (!check.success) return { success: false };

    return setFinishRegisterCookie(token);
}

export async function StoreResetPasswordToken(token: string) {
    if (typeof token !== 'string') return { success: false };

    const check = await verifyToken({ token, typ: 'resetpass' });
    if (!check.success) return { success: false };

    return setResetPasswordCookie(token);
}
