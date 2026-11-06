import { getProductImageKey } from '@/lib/lojabd';
import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import styles from './searchpage.module.css';

/** Card de produto da listagem (busca e página de grupo). */
export const ProductResult = ({ data }: { data: any }) => {
    return (
        <Link
            href={`/produto/${data.codbarra}`}
            className={`${styles.product} flex_container clear`}
        >
            <Suspense
                fallback={
                    <Image
                        alt={`Carregando...`}
                        width={64}
                        height={64}
                        src={'/images/default_product.png'}
                    />
                }
            >
                <ProductImageWrapper
                    codbarra={data.codbarra}
                    descricao={data.descricao}
                    grupo={data.grupo ?? null}
                />
            </Suspense>

            <div className={`${styles.info}`}>
                <p className={styles.tt}>{data.descricao.replace(/\*$/, '')}</p>
                <p>Código: {data.codbarra}</p>

                <p style={{ fontSize: '1rem', fontWeight: 'bolder' }}>
                    {formatCurrencyWithLeadingZero(data.valorminimo)}
                </p>
            </div>
        </Link>
    );
};

async function ProductImageWrapper({
    codbarra,
    descricao,
    grupo,
}: {
    codbarra: string;
    descricao: string;
    grupo: string | null;
}) {
    const image = await getProductImageKey(codbarra, descricao, grupo);

    return (
        <Image
            alt={`Produto ${descricao}`}
            width={64}
            height={64}
            src={image}
            style={{ objectFit: 'cover' }}
        />
    );
}
