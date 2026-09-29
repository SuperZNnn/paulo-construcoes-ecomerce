'use client';

import { EraseCookie } from '@/actions/commerce';
import { useEffect, useState } from 'react';

interface CountdownProps {
    expiresAt: number;
}

export default function Countdown({ expiresAt }: CountdownProps) {
    const [isMounted, setIsMounted] = useState(false);
    const [remaining, setRemaining] = useState(0);

    const calculateRemaining = () => {
        const now = Math.floor(Date.now() / 1000);
        return Math.max(expiresAt - now, 0);
    };

    useEffect(() => {
        setIsMounted(true);
        setRemaining(calculateRemaining());

        const interval = setInterval(() => {
            const value = calculateRemaining();
            setRemaining(value);

            if (value <= 0) {
                clearInterval(interval);
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [expiresAt]);

    if (!isMounted) {
        return <>--:--:--</>;
    }

    const hours = Math.floor(remaining / 3600);
    const minutes = Math.floor((remaining % 3600) / 60);
    const seconds = remaining % 60;

    return (
        <>
            {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:
            {String(seconds).padStart(2, '0')}
        </>
    );
}

export function Teste() {
    return (
        <button
            onClick={async () => {
                await EraseCookie();
            }}
        >
            Teste
        </button>
    );
}
