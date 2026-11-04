import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

// Gera /robots.txt: libera a loja e bloqueia áreas privadas/técnicas.
export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            {
                userAgent: '*',
                allow: '/',
                disallow: [
                    '/api/',
                    '/webhooks/',
                    '/sso/',
                    '/token/',
                    '/carrinho',
                    '/finalizarpagamento',
                    '/order/',
                    '/notifications/',
                ],
            },
        ],
        sitemap: `${SITE_URL}/sitemap.xml`,
        host: SITE_URL,
    };
}
