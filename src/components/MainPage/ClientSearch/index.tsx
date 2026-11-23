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
    flexivel: 'flex',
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
        <div className={styles.search_area}>
            <form
                role='search'
                className={styles.input_container}
                onSubmit={(e) => {
                    e.preventDefault();
                    handleSearch();
                }}
            >
                <label htmlFor='busca-produtos' className='sr_only'>
                    Buscar produtos
                </label>
                <div className={styles.field}>
                    <img
                        src={'/images/icons/search.png'}
                        width={18}
                        height={18}
                        alt=''
                    />
                    <input
                        id='busca-produtos'
                        ref={inputRef}
                        type='search'
                        enterKeyHint='search'
                        placeholder='O que você procura? Ex.: fio flexível, cimento'
                        className={styles.input}
                    />
                </div>

                <button type='submit' className={styles.submit}>
                    Buscar
                </button>
            </form>

            {/* Ao lado da busca; em tela pequena fica embaixo (CSS). */}
            <CodeSearch className={styles.code_button} />
        </div>
    );
}
