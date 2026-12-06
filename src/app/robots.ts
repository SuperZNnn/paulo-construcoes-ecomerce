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
                    // Busca: cada termo vira uma página nova renderizada no servidor;
                    // robôs varrendo buscas gastam CPU à toa (ela já é noindex).
                    '/search',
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
