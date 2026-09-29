'use client';

import { ReactNode, useEffect, useState } from 'react';
import styles from './ModalContainer.module.css';

/**
 * Renderiza o conteúdo do modal.
 *
 * @param handleClose Fecha o modal executando a animação de saída.
 * @param runAnim Indica se a animação de saída está ativa.
 */
type ModalChildren = (
    handleClose: (callback?: () => void) => void,
    runAnim: boolean,
    forceClose: (callback?: () => void) => void,
) => ReactNode;

export default function ModalContainer({
    children,
    setShow,

    isFlex,
    noOut,
}: {
    /**
     * Função para executar a desmontagem
     * do modal no componente pai
     */
    setShow: () => void;
    children: ModalChildren;
    forceClose?: () => void;

    isFlex?: boolean;
    noOut?: boolean;
}) {
    const [runAnim, setRunAnim] = useState<boolean>(false);

    const handleClose = (callback?: () => void) => {
        if (noOut) return;

        forceClose(callback);
    };

    const forceClose = (callback?: () => void) => {
        setRunAnim(true);

        setTimeout(() => {
            setShow();

            if (callback) callback();
        }, 500);
    };

    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                handleClose();
            }
        };

        window.addEventListener('keydown', handleKey);

        return () => {
            window.removeEventListener('keydown', handleKey);
        };
    }, []);

    return (
        <div
            className={`${styles.container} ${isFlex ? 'flex_container' : ''} ${runAnim ? 'anim_fadeOut' : 'anim_fadeIn'}`}
        >
            <button
                className={styles.inv_button}
                onClick={() => {
                    handleClose();
                }}
            />

            {children(handleClose, runAnim, forceClose)}
        </div>
    );
}
