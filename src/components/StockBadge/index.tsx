import styles from './StockBadge.module.css';

/** Até quantos (un, kg ou m) conta como "Últimas unidades". */
export const LOW_STOCK = 3;

/** Tarja de estoque dos cards: Em estoque / Últimas unidades / Sem estoque. */
export default function StockBadge({ stock }: { stock: unknown }) {
    const n = Number(stock);
    if (!Number.isFinite(n)) return null;

    const [label, tone] =
        n <= 0
            ? ['Sem estoque', styles.out]
            : n <= LOW_STOCK
              ? ['Últimas unidades', styles.low]
              : ['Em estoque', styles.ok];

    return <span className={`${styles.badge} ${tone}`}>{label}</span>;
}
