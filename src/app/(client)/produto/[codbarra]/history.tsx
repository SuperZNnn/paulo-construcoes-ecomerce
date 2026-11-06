'use client';

import { useEffect } from 'react';

/** Máximo de produtos guardados em 'Visitados Recentemente'. */
const MAX_HISTORY = 10;

interface ProductHistoryProps {
    codbarra: string;
}

export default function ProductHistory({ codbarra }: ProductHistoryProps) {
    useEffect(() => {
        if (!codbarra) return;

        try {
            const STORAGE_KEY = 'product_history';

            const existingHistory = localStorage.getItem(STORAGE_KEY);
            let history: string[] = [];

            if (existingHistory) {
                const parsed = JSON.parse(existingHistory);
                if (Array.isArray(parsed)) {
                    history = parsed;
                }
            }

            history = history.filter((item) => item !== codbarra);

            history.unshift(codbarra);

            if (history.length > MAX_HISTORY) {
                history = history.slice(0, MAX_HISTORY);
            }

            localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
        } catch (error) {
            console.error('Erro ao salvar histórico no localStorage:', error);
        }
    }, [codbarra]);

    return null;
}
