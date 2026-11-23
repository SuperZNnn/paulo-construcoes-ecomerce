import Link from 'next/link';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import { normalizeUnit, priceSuffix } from '@/utils/units';
import { getProductImageKeys } from '@/lib/lojabd';
import styles from './searchpage.module.css';
import StockBadge from '@/components/StockBadge';

/**
 * Adiciona `image` a cada produto da API.
 * PERFORMANCE: antes cada card buscava a própria imagem (1 a 3 queries por
 * produto — uma busca com 200 resultados virava centenas de queries).
 * Agora é um lote só.
 */
export async function withImages<T extends Record<string, any>>(
    products: T[],
): Promise<(T & { image: string })[]> {
    const images = await getProductImageKeys(
        products.map((p) => ({
            codbarra: p.codbarra,
            descricao: p.descricao,
            grupo: p.grupo ?? null,
        })),
    );
    return products.map((p, i) => ({ ...p, image: images[i] }));
}

/** Card de produto da listagem (busca e página de grupo). */
export const ProductResult = ({ data }: { data: any }) => {
    return (
        <Link
            href={`/produto/${data.codbarra}`}
            className={styles.product}
        >
            <div className={styles.image_wrap}>
                <img
                    alt={`Produto ${data.descricao}`}
                    width={160}
                    height={160}
                    src={data.image ?? '/images/default_product.png'}
                    loading='lazy'
                    style={{ objectFit: 'cover' }}
                />
                <StockBadge stock={data.qtddisponivel} />
            </div>

            <div className={`${styles.info}`}>
                <p className={styles.tt}>{data.descricao.replace(/\*$/, '')}</p>
                <p className={styles.code}>Código: {data.codbarra}</p>

                <p className={styles.price_label}>À vista no Pix</p>
                <p className={styles.price}>
                    {formatCurrencyWithLeadingZero(data.valorminimo)}
                    <small>{priceSuffix(normalizeUnit(data.unidade))}</small>
                </p>

                <span className={styles.see}>Ver produto</span>
            </div>
        </Link>
    );
};
