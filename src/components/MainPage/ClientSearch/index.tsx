'use client';

import styles from './Search.module.css';
import { useRef } from 'react';
import { useRouter } from 'nextjs-toploader/app';
import CodeSearch from '@/components/CodeSearch';

const abrev: Record<string, string> = {
    plastico: 'plast',
    regulador: 'regul',
    mangueira: 'mang',
    adaptador: 'adapt',
    cabeca: 'cabec',
    parafuso: 'paraf',
    abracador: 'abrac',
    abracadeira: 'abrac',
};

export default function ClientSearch() {
    const router = useRouter();
    const inputRef = useRef<HTMLInputElement>(null);

    const handleSearch = () => {
        const rawValue = inputRef.current?.value || '';
        if (!rawValue.trim()) return;

        const normalized = rawValue
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/ç/g, 'c');

        const words = normalized.split(/\s+/);
        const processedWords = words.map((word) => abrev[word] || word);
        const finalQuery = processedWords.join(' ');

        router.push(`/search?query=${encodeURIComponent(finalQuery)}`);
    };

    return (
        <div className={`${styles.search_area} flex_container`}>
            <div className={`${styles.input_container} flex_container`}>
                <input
                    ref={inputRef}
                    placeholder='Buscar'
                    className={styles.input}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSearch();
                    }}
                />

                <button title='Pesquisar' onClick={handleSearch}>
                    <img
                        src={'/images/icons/search.png'}
                        width={20}
                        height={20}
                        alt='Pesquisar'
                    />
                </button>
            </div>

            {/* Ao lado da busca; em tela pequena fica embaixo (CSS). */}
            <CodeSearch className={styles.code_button} />
        </div>
    );
}
