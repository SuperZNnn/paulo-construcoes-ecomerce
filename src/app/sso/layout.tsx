import type { Metadata } from 'next';

// SEO: páginas de conta/autenticação não devem aparecer no Google.
export const metadata: Metadata = {
    title: 'Minha conta',
    robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
