import { readFile } from 'fs/promises';
import path from 'path';
import { getProductImageKey, QueryBarCodeCached } from '@/lib/lojabd';
import { isValidProductId } from '@/utils/security';

// Imagem do produto para a prévia de links (WhatsApp, Facebook etc.).
// O link assinado do S3 expira, então essa rota busca uma URL nova a cada
// pedido e devolve os bytes da imagem num endereço fixo da loja.

const DEFAULT_IMAGE = '/images/default_product.png';
const MAX_BYTES = 5 * 1024 * 1024;

async function defaultImage() {
    const file = await readFile(path.join(process.cwd(), 'public', DEFAULT_IMAGE));
    return new Response(new Uint8Array(file), {
        headers: {
            'Content-Type': 'image/png',
            'Cache-Control': 'public, max-age=86400, s-maxage=86400',
        },
    });
}

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ codbarra: string }> },
) {
    const { codbarra } = await params;
    if (!isValidProductId(codbarra)) return defaultImage();

    try {
        const found = await QueryBarCodeCached({ key: codbarra });
        const descricao = found.success
            ? (found.data?.produtos?.[0]?.descricao ?? '')
            : '';

        const grupo = found.success
            ? (found.data?.produtos?.[0]?.grupo ?? null)
            : null;

        const imageUrl = await getProductImageKey(codbarra, descricao, grupo);

        // Só busca imagens do S3 (URL assinada); o resto vira a imagem padrão.
        if (!imageUrl || !imageUrl.startsWith('https://')) return defaultImage();

        const response = await fetch(imageUrl);
        const contentType = response.headers.get('content-type') ?? '';
        if (!response.ok || !contentType.startsWith('image/'))
            return defaultImage();

        const buffer = await response.arrayBuffer();
        if (buffer.byteLength > MAX_BYTES) return defaultImage();

        return new Response(buffer, {
            headers: {
                'Content-Type': contentType,
                // 1 dia no navegador/CDN (a função não roda de novo para o mesmo produto).
                'Cache-Control':
                    'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
            },
        });
    } catch (error) {
        console.error('Erro ao gerar imagem de prévia do produto:', error);
        return defaultImage();
    }
}
