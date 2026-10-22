import type { Metadata } from 'next';
import { Inter, Sansation } from 'next/font/google';
import './globals.css';
import NextTopLoader from 'nextjs-toploader';
import { ToastsCtxProvider } from '@/hooks/useToasts/useToasts';
import { DeleteExpired } from '@/actions/auth';

const sansationFont = Sansation({
    variable: '--font-sansation',
    subsets: ['latin'],
    weight: ['300', '400', '700'],
});

const interFont = Inter({
    variable: '--font-inter',
    subsets: ['latin'],
});

const description = 'AAAAAAAAAAA';

export const metadata: Metadata = {
    metadataBase: new URL(
        process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
    ),
    title: 'Paulo Construções',

    icons: ['/images/logo.png'],

    openGraph: {
        title: 'Paulo Construções',
        url: process.env.NEXT_PUBLIC_APP_URL!,
        description,
        images: [
            {
                url: '/images/web_thumb.jpg',
                width: 512,
                height: 512,
            },
        ],
        locale: 'pt_BR',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Paulo Construções',
        description,
        images: ['/images/web_thumb.jpg'],
    },
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
    await DeleteExpired();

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
