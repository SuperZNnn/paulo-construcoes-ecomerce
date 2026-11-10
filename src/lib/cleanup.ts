import 'server-only';

import { prisma } from '@/lib/prisma';

// Remove cadastros/tokens vencidos. Antes rodava no layout raiz, ou seja,
// 4 escritas no banco em TODA requisição do site (e impedia qualquer cache
// de página). Agora roda só nos fluxos que leem esses registros (cadastro,
// login, recuperação de senha). Também saiu de actions/auth.ts ('use
// server'), onde era um endpoint público que qualquer um podia chamar.
export async function DeleteExpired() {
    const now = Date.now();

    await Promise.all([
        prisma.waitingUser.deleteMany({
            where: {
                createdAt: { lt: new Date(now - 10 * 60 * 1000) },
            },
        }),
        prisma.tokenManager.deleteMany({
            where: {
                createdAt: { lt: new Date(now - 10 * 60 * 1000) },
                type: {
                    in: ['resetpassword', 'resetpasswordfunc'],
                },
            },
        }),
        prisma.tokenManager.deleteMany({
            where: {
                createdAt: { lt: new Date(now - 15 * 60 * 1000) },
                type: {
                    in: ['finishfunc', 'pendingemail'],
                },
            },
        }),
        prisma.funcionario.updateMany({
            where: {
                notDate: { lt: new Date(now - 15 * 60 * 1000) },
            },
            data: {
                notActive: false,
                notDate: null,
            },
        }),
    ]);
}
