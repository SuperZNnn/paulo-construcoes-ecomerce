'use client';

// SEGURANÇA: usa a action que valida o tipo do token antes de gravar o cookie.
import { StoreResetPasswordToken } from '@/actions/tokencookies';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useRouter } from 'nextjs-toploader/app';

export default function ResetPClient({ token }: { token: string }) {
    const router = useRouter();
    const params = useSearchParams();

    const [dots, setDots] = useState<string>('');

    useEffect(() => {
        const customParams = params.get('more');

        const fetchData = async () => {
            const res = await StoreResetPasswordToken(token);
            if (res.success) {
                router.push(
                    `/sso/resetpassword${customParams ? `?${customParams}` : ''}`,
                );
                return;
            }

            router.push('/sso/auth');
        };

        fetchData();

        const interval = setInterval(() => {
            setDots((prev) => {
                if (prev === '...') return '';
                return prev + '.';
            });
        }, 500);

        return () => clearInterval(interval);
    }, []);

    return (
        <main
            className='normal_main'
            style={{ backgroundColor: 'var(--blue)' }}
        >
            <section>
                <h1
                    style={{
                        fontFamily: 'var(--font-sansation)',
                        color: 'var(--white)',
                    }}
                >
                    Carregando{dots}
                </h1>
            </section>
        </main>
    );
}
