'use client';

import styles from './toasts.module.css';
import {
    createContext,
    CSSProperties,
    useCallback,
    useContext,
    useState,
} from 'react';

export type Toasts = {
    id: string;
    type: 'loading' | 'success' | 'warn' | 'err' | 'error';
    time?: number;
    text: string;
};
export type UseToasts = {
    /**
     * Adiciona um novo toast à lista.
     *
     * @param data Dados do toast, exceto o ID que é gerado automaticamente.
     * @returns ID único do toast criado.
     */
    addToast: (data: Omit<Toasts, 'id'>) => string | undefined;
    /**
     * Finaliza e remove um toast.
     *
     * Executa a animação de saída e remove o elemento
     * do DOM após sua conclusão.
     *
     * @param toastId ID do toast que será removido.
     */
    setDone: (toastId: string) => void;
    toasts: Toasts[] | undefined;
};

export function ToastsContainer() {
    const { toasts, setDone } = useToasts();

    return (
        <div className={`${styles.container} flex_container clear column`}>
            {toasts?.map((item) => {
                let tt = styles.loading;
                if (item.type === 'success') tt = styles.success;
                else if (item.type === 'err' || item.type === 'error')
                    tt = styles.error;
                else if (item.type === 'warn') tt = styles.warn;

                let timeout: ReturnType<typeof setTimeout>;

                if (item.type !== 'loading') {
                    timeout = setTimeout(
                        () => {
                            setDone(item.id);
                        },
                        (item.time ?? 3) * 1000,
                    );
                }

                return (
                    <div
                        key={item.id}
                        id={`toast_${item.id}`}
                        className={`${styles.toast} ${tt} flex_container clear column`}
                    >
                        <button
                            className={styles.close}
                            onClick={() => {
                                setDone(item.id);
                                if (timeout) clearTimeout(timeout);
                            }}
                        >
                            X
                        </button>
                        <p>{item.text}</p>

                        {item.type === 'loading' && (
                            <div className={`${styles.infinite_loader}`}>
                                <div
                                    className={`${styles.scroller} flex_container evenly`}
                                >
                                    <div />
                                    <div />
                                    <div />
                                    <div />
                                    <div />
                                </div>
                            </div>
                        )}
                        {item.type !== 'loading' && (
                            <div className={`${styles.loader}`}>
                                <div
                                    className={styles.bar}
                                    style={
                                        {
                                            '--time': `${item.time ?? 3}s`,
                                        } as CSSProperties
                                    }
                                />
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

/**
 * Hook para acessar o contexto de toasts.
 *
 * Disponibiliza funções para criar, remover e
 * controlar notificações da aplicação.
 *
 * @throws Error Caso seja utilizado fora do ToastsCtxProvider.
 */
export const useToasts = () => {
    const context = useContext(ToastsContext);
    if (!context) throw new Error('ToastsContext precisa do ToastsCtxProvider');

    return context;
};

const ToastsContext = createContext<UseToasts | undefined>(undefined);

/**
 * Provider responsável por gerenciar o estado global dos toasts.
 *
 * Deve envolver a aplicação para que o hook useToasts
 * possa ser utilizado em qualquer componente filho.
 */
export const ToastsCtxProvider = ({
    children,
}: {
    children: React.ReactNode;
}) => {
    const [toasts, setToastsList] = useState<Toasts[]>();

    const addToast = useCallback((data: Omit<Toasts, 'id'>) => {
        const id = crypto.randomUUID();

        setToastsList((prev) => [...(prev ?? []), { ...data, id }]);

        return id;
    }, []);

    const setDone = useCallback(
        (toastId: string) => {
            const element = document.querySelector<HTMLDivElement>(
                `#toast_${toastId}`,
            );
            const toastsContainer = document.querySelector<HTMLDivElement>(
                `.${styles.container}`,
            );
            if (!element || !toastsContainer) return;

            element.classList.add(styles.out);

            setTimeout(() => {
                element.remove();
            }, 500);

            if (toastsContainer.children.length === 0) setToastsList([]);
        },
        [toasts],
    );

    return (
        <ToastsContext.Provider value={{ addToast, setDone, toasts }}>
            {children}
            <ToastsContainer />
        </ToastsContext.Provider>
    );
};
