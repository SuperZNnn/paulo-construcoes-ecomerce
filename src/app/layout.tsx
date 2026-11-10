import type { Metadata } from 'next';
import { Inter, Sansation } from 'next/font/google';
import './globals.css';
import NextTopLoader from 'nextjs-toploader';
import { ToastsCtxProvider } from '@/hooks/useToasts/useToasts';
import {
    SITE_DESCRIPTION,
    SITE_KEYWORDS,
    SITE_TITLE,
    SITE_URL,
    STORE,
} from '@/lib/seo';

const sansationFont = Sansation({
    variable: '--font-sansation',
    subsets: ['latin'],
    weight: ['300', '400', '700'],
});

const interFont = Inter({
    variable: '--font-inter',
    subsets: ['latin'],
});

export const metadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    title: {
        default: SITE_TITLE,
        // Páginas internas: "Nome do produto | Paulo Construções"
        template: '%s | Paulo Construções',
    },
    description: SITE_DESCRIPTION,
    keywords: SITE_KEYWORDS,
    applicationName: STORE.name,
    authors: [{ name: STORE.name, url: SITE_URL }],
    creator: STORE.name,
    publisher: STORE.name,
    category: 'Materiais de construção',
    icons: {
        icon: STORE.logo,
        apple: STORE.logo,
    },
    formatDetection: { telephone: true, address: true, email: true },
    robots: {
        index: true,
        follow: true,
        googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
        },
    },
    // Código do Google Search Console (Configurações > Verificação de
    // propriedade > Tag HTML). Defina GOOGLE_SITE_VERIFICATION no .env.
    verification: process.env.GOOGLE_SITE_VERIFICATION
        ? { google: process.env.GOOGLE_SITE_VERIFICATION }
        : undefined,
    other: {
        'geo.region': 'BR-PE',
        'geo.placename': 'Timbaúba',
        'geo.position': `${STORE.geo.latitude};${STORE.geo.longitude}`,
        ICBM: `${STORE.geo.latitude}, ${STORE.geo.longitude}`,
    },
    openGraph: {
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
        url: '/',
        siteName: STORE.name,
        images: [
            {
                url: STORE.image,
                width: 512,
                height: 512,
                alt: 'Paulo Construções - Materiais de Construção em Timbaúba - PE',
            },
        ],
        locale: 'pt_BR',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
        images: [STORE.image],
    },
};

// PERFORMANCE: não chama mais DeleteExpired() aqui (rodava 4 escritas no
// banco em toda requisição e deixava TODAS as páginas dinâmicas). Ver
// src/lib/cleanup.ts.
export default function RootLayout({ children }: LayoutProps<'/'>) {
    return (
        <html
            lang='pt-BR'
            className={`${sansationFont.variable} ${interFont.variable}`}
        >
            <body>
                <NextTopLoader
                    color='#191919'
                    initialPosition={0.08}
                    crawlSpeed={200}
                    height={2}
                    crawl={true}
                    showSpinner={false}
                    easing='ease'
                    speed={200}
                />
                <ToastsCtxProvider>{children}</ToastsCtxProvider>
            </body>
        </html>
    );
}
