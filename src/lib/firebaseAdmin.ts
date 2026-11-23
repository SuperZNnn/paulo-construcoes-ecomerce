import 'server-only';
import { initializeApp, getApps, getApp, cert, App } from 'firebase-admin/app';
import { Auth, getAuth } from 'firebase-admin/auth';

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
 * Inicia o Firebase Admin na primeira vez que for usado (antes era no import:
 * um erro na chave derrubava a action inteira com 500, sem mensagem útil).
 * Lança um Error com o motivo, sem expor a chave.
 */
export function getAdminAuth(): Auth {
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
        throw new Error(`Firebase Admin: variável não definida: ${missing.join(', ')}`);

    if (
        !privateKey.includes('-----BEGIN PRIVATE KEY-----') ||
        !privateKey.includes('-----END PRIVATE KEY-----')
    )
        throw new Error(
            'Firebase Admin: FIREBASE_PRIVATE_KEY não está no formato "-----BEGIN PRIVATE KEY----- ... -----END PRIVATE KEY-----".',
        );

    let app: App;
    try {
        app =
            getApps().length === 0
                ? initializeApp({
                      credential: cert({ projectId, clientEmail, privateKey }),
                  })
                : getApp();
    } catch (err) {
        throw new Error(
            `Firebase Admin: credencial inválida (${(err as Error)?.message ?? 'erro desconhecido'}).`,
        );
    }

    cached = getAuth(app);
    return cached;
}
