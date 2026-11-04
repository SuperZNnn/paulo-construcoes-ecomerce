import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { absoluteUrl } from '@/lib/seo';

// Gera /sitemap.xml para o Google descobrir as páginas da loja.
// Regenerado a cada 1 hora.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const now = new Date();

    const pages: MetadataRoute.Sitemap = [
        {
            url: absoluteUrl('/'),
            lastModified: now,
            changeFrequency: 'daily',
            priority: 1,
        },
        {
            url: absoluteUrl('/termos'),
            lastModified: now,
            changeFrequency: 'yearly',
            priority: 0.2,
        },
    ];

    try {
        const products = await prisma.products.findMany({
            select: { code: true },
            orderBy: { sells: 'desc' },
        });

        for (const { code } of products) {
            if (!code) continue;
            pages.push({
                url: absoluteUrl(`/produto/${encodeURIComponent(code)}`),
                lastModified: now,
                changeFrequency: 'weekly',
                priority: 0.8,
            });
        }
    } catch (error) {
        // Banco fora do ar: publica ao menos as páginas fixas.
        console.error('sitemap: falha ao listar produtos', error);
    }

    return pages;
}
