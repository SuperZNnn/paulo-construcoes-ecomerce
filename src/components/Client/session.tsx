'use client';

import { DestroySession } from '@/actions/auth';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function DestroySessionComp() {
    const router = useRouter();

    useEffect(() => {
        const destroySession = async () => {
            await DestroySession();

            router.push('/sso/auth');
        };

        destroySession();
    }, []);

    return null;
}
