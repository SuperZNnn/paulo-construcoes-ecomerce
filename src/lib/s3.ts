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

// PERFORMANCE: antes cada render gerava uma URL assinada diferente (data da
// assinatura = agora, validade 15 min). Resultado: o navegador nunca
// aproveitava o cache da imagem e páginas em cache (ISR) ficavam com links
// vencidos. Agora a assinatura usa o início do dia (UTC) e vale 7 dias
// (máximo do S3): a mesma imagem tem a MESMA URL o dia inteiro e o link
// continua válido por pelo menos 6 dias.
const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRES_IN = 7 * 24 * 60 * 60;

export async function signS3Key(key: string): Promise<string> {
    const signingDate = new Date(Math.floor(Date.now() / DAY_MS) * DAY_MS);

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
