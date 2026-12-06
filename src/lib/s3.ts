import 'server-only';

import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3 = new S3Client({
    region: process.env.AWS_REGION!,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
});

// URL assinada estável: a assinatura usa o início do dia (UTC) e vale 7 dias
// (máximo do S3). A mesma imagem tem a mesma URL o dia inteiro (o cache do
// navegador funciona) e páginas em cache (ISR) não ficam com link vencido.
const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRES_IN = 7 * 24 * 60 * 60;

// PERFORMANCE (CPU na Vercel): a URL é igual o dia inteiro, então guarda em
// memória e só assina de novo quando o dia muda. Busca/grupos assinam dezenas
// de imagens por página; assinar custa CPU (HMAC + middlewares do SDK).
const MAX_SIGNED_CACHE = 5000;
const signedCache = new Map<string, { day: number; url: string }>();

export async function signS3Key(key: string): Promise<string> {
    const day = Math.floor(Date.now() / DAY_MS);
    const hit = signedCache.get(key);
    if (hit && hit.day === day) return hit.url;

    const url = await sign(key, new Date(day * DAY_MS));
    if (signedCache.size >= MAX_SIGNED_CACHE) signedCache.clear();
    signedCache.set(key, { day, url });
    return url;
}

function sign(key: string, signingDate: Date): Promise<string> {
    return getSignedUrl(
        s3,
        new GetObjectCommand({
            Bucket: process.env.AWS_BUCKET_NAME!,
            Key: key,
        }),
        { expiresIn: EXPIRES_IN, signingDate },
    );
}

/** Compatível com o antigo getSignedImage do ProductsContainer. */
export async function getSignedImage(image: string | null, noPref?: boolean) {
    if (!image) return null;
    if (noPref) return signS3Key(image);
    if (image.startsWith('AWS__')) return signS3Key(image.replace('AWS__', ''));
    return null;
}
