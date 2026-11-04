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
                minHeight: '80vh',
                justifyContent: 'center',
                gap: '1.5vh',
                textAlign: 'center',
                padding: '2vh',
            }}
        >
            <h1>Página não encontrada</h1>
            <p>
                O produto ou página que você procura não existe ou foi removido.
            </p>
            <Link href='/'>Voltar para a Paulo Construções</Link>
        </main>
    );
}
