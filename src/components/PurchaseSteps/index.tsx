import styles from './PurchaseSteps.module.css';

const STEPS = [
    { name: 'Carrinho', desc: 'Confira os produtos' },
    { name: 'Dados e entrega', desc: 'Retirar ou receber' },
    { name: 'Confirmação da loja', desc: 'Em até 5 minutos' },
    { name: 'Pagamento', desc: 'Pix ou cartão' },
];

/**
 * Etapas da compra, para o cliente saber onde está e o que vem depois.
 * Só visual: não muda nada no fluxo.
 * `current` = etapa atual (1 a 4); `allDone` marca todas como concluídas.
 */
export default function PurchaseSteps({
    current,
    allDone,
}: {
    current: 1 | 2 | 3 | 4;
    allDone?: boolean;
}) {
    return (
        <ol aria-label='Etapas da compra' className={styles.steps}>
            {STEPS.map((step, i) => {
                const n = i + 1;
                const state = allDone || n < current ? 'done' : n === current ? 'current' : 'next';

                return (
                    <li
                        key={step.name}
                        className={`${styles.step} ${styles[state]}`}
                        aria-current={state === 'current' ? 'step' : undefined}
                    >
                        <span className={styles.number} aria-hidden='true'>
                            {state === 'done' ? '✓' : n}
                        </span>
                        <span className={styles.text}>
                            <strong>{step.name}</strong>
                            <span>{step.desc}</span>
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}
