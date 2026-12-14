import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Página não encontrada',
    robots: { index: false, follow: true },
};

export default function NotFound() {
    return (
        <main
            className='flex_container column'
            style={{
                height: '100vh',
                justifyContent: 'center',
                gap: '1.5vh',
                textAlign: 'center',
                padding: '2vh',
                background: 'linear-gradient(180deg, var(--blue) 0%, var(--aqua) 100%);'
            }}
        >
            <h1 style={{ fontFamily: 'var(--font-sansation)', color: 'var(--white)' }}>Página não encontrada</h1>
            <p style={{ fontFamily: 'var(--font-inter)', color: 'var(--white)' }}>
                O produto ou página que você procura não existe ou foi removido.
            </p>
            <Link prefetch={false} style={{ fontFamily: 'var(--font-inter)', color: 'var(--black)', textDecoration: 'underline' }} href='/'>Voltar para a Paulo Construções</Link>
        </main>
    );
}
