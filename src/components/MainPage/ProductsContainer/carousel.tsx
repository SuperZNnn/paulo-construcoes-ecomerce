'use client';

import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import styles from './ProductsContainer.module.css';

/** Tempo entre cada passagem automática. */
const AUTOPLAY_MS = 5000;

/**
 * Carrossel dos containers da página inicial: botões de voltar/avançar e
 * passagem automática. Passa uma "página" (o que cabe na tela) por vez e,
 * no fim, volta para o começo. Pausa com o mouse em cima, com o foco do
 * teclado dentro, enquanto o dedo arrasta, com a aba escondida e para quem
 * pediu menos movimento no sistema.
 */
export default function Carousel({
    children,
    label,
}: {
    children: ReactNode;
    label: string;
}) {
    const trackRef = useRef<HTMLDivElement>(null);
    const [paused, setPaused] = useState(false);
    const [canPrev, setCanPrev] = useState(false);
    const [canNext, setCanNext] = useState(false);

    const updateButtons = useCallback(() => {
        const el = trackRef.current;
        if (!el) return;
        setCanPrev(el.scrollLeft > 4);
        setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    }, []);

    /** Anda uma página para frente (1) ou para trás (-1). */
    const go = useCallback((direction: 1 | -1, loop = false) => {
        const el = trackRef.current;
        if (!el) return;

        const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
        const atStart = el.scrollLeft <= 4;

        if (loop && direction === 1 && atEnd) {
            el.scrollTo({ left: 0, behavior: 'smooth' });
            return;
        }
        if (loop && direction === -1 && atStart) {
            el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
            return;
        }

        // Uma "página" = largura visível (menos um respiro de 1 card parcial).
        el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: 'smooth' });
    }, []);

    // Botões habilitados conforme a posição (e quando a tela muda de tamanho).
    useEffect(() => {
        const el = trackRef.current;
        if (!el) return;

        updateButtons();
        el.addEventListener('scroll', updateButtons, { passive: true });
        const ro = new ResizeObserver(updateButtons);
        ro.observe(el);

        return () => {
            el.removeEventListener('scroll', updateButtons);
            ro.disconnect();
        };
    }, [updateButtons, children]);

    // Passagem automática.
    useEffect(() => {
        if (paused) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
            return;

        const timer = setInterval(() => {
            if (document.visibilityState !== 'visible') return;
            const el = trackRef.current;
            // Nada para passar (tudo cabe na tela).
            if (!el || el.scrollWidth <= el.clientWidth + 4) return;
            go(1, true);
        }, AUTOPLAY_MS);

        return () => clearInterval(timer);
    }, [paused, go]);

    return (
        <div
            className={styles.carousel}
            role='region'
            aria-roledescription='carrossel'
            aria-label={label}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node))
                    setPaused(false);
            }}
            onTouchStart={() => setPaused(true)}
            onTouchEnd={() => setPaused(false)}
        >
            <button
                type='button'
                className={`${styles.nav_button} ${styles.prev}`}
                onClick={() => go(-1, true)}
                aria-label='Voltar'
                disabled={!canPrev && !canNext}
            >
                <svg width='22' height='22' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
                    <path d='M15 18l-6-6 6-6' />
                </svg>
            </button>

            <div ref={trackRef} className={styles.scroller}>
                {children}
            </div>

            <button
                type='button'
                className={`${styles.nav_button} ${styles.next}`}
                onClick={() => go(1, true)}
                aria-label='Avançar'
                disabled={!canPrev && !canNext}
            >
                <svg width='22' height='22' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
                    <path d='M9 18l6-6-6-6' />
                </svg>
            </button>
        </div>
    );
}
