import 'server-only';
import type { Auth } from 'firebase-admin/auth';

/**
 * Limpa o valor da variável de ambiente. Na Vercel o valor fica EXATAMENTE
 * como foi colado: aspas em volta e "\n" escrito (em vez de quebra de linha)
 * quebravam a chave privada, e o login com Google dava erro 500.
 */
function cleanEnv(value: string | undefined) {
    let v = (value ?? '').trim();
    const quoted = /^(["'])([\s\S]*)\1$/.exec(v);
    if (quoted) v = quoted[2];
    return v;
}

function readPrivateKey() {
    return cleanEnv(process.env.FIREBASE_PRIVATE_KEY)
        .replace(/\\n/g, '\n')
        .replace(/\r\n/g, '\n');
}

let cached: Auth | null = null;

/**
 * Inicia o Firebase Admin na primeira vez que for usado. O pacote é carregado
 * aqui dentro (import dinâmico): se ele não carregar no servidor, o erro é
 * capturado e logado com o motivo, em vez de derrubar a action inteira
 * ("React error #441" / 500 sem mensagem). Lança um Error com o motivo, sem
 * expor a chave.
 *
 * Fica no firebase-admin 13: o 14 usa jwks-rsa 4 -> jose 6 (só ESM), que a
 * Vercel não carrega ("ERR_REQUIRE_ESM ... jose/dist/webapi/index.js").
 */
export async function getAdminAuth(): Promise<Auth> {
    if (cached) return cached;

    const projectId = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_PROJECT_ID);
    const clientEmail = cleanEnv(process.env.FIREBASE_CLIENT_EMAIL);
    const privateKey = readPrivateKey();

    const missing = [
        !projectId && 'NEXT_PUBLIC_FIREBASE_AUTH_PROJECT_ID',
        !clientEmail && 'FIREBASE_CLIENT_EMAIL',
        !privateKey && 'FIREBASE_PRIVATE_KEY',
    ].filter(Boolean);
    if (missing.length)
        throw new Error(
            `Firebase Admin: variável não definida: ${missing.join(', ')}`,
        );

    if (
        !privateKey.includes('-----BEGIN PRIVATE KEY-----') ||
        !privateKey.includes('-----END PRIVATE KEY-----')
    )
        throw new Error(
            'Firebase Admin: FIREBASE_PRIVATE_KEY não está no formato "-----BEGIN PRIVATE KEY----- ... -----END PRIVATE KEY-----".',
        );

    let appModule: typeof import('firebase-admin/app');
    let authModule: typeof import('firebase-admin/auth');
    try {
        [appModule, authModule] = await Promise.all([
            import('firebase-admin/app'),
            import('firebase-admin/auth'),
        ]);
    } catch (err) {
        throw new Error(
            `Firebase Admin: o pacote não carregou no servidor (Node ${process.version}): ${(err as Error)?.message ?? err}`,
        );
    }

    try {
        const { initializeApp, getApps, getApp, cert } = appModule;
        const app =
            getApps().length === 0
                ? initializeApp({
                      credential: cert({ projectId, clientEmail, privateKey }),
                  })
                : getApp();
        cached = authModule.getAuth(app);
        return cached;
    } catch (err) {
        throw new Error(
            `Firebase Admin: credencial inválida (${(err as Error)?.message ?? 'erro desconhecido'}).`,
        );
    }
}
