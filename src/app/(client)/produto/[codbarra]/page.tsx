import { redirect } from 'next/navigation';
import styles from './productpage.module.css';
import Link from 'next/link';
import Image from 'next/image';
import ShareButton from '@/components/ProductPage/share';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import CheckoutActions from './client';
import { getProductImageKey, QueryBarCode } from '@/lib/lojabd';
import { Products } from '@/generated/prisma/client';

export default async function ProductPage({
    params,
}: {
    params: Promise<{ codbarra: string }>;
}) {
    const { codbarra } = await params;

    const prodFind = await QueryBarCode({ key: codbarra })
    if (prodFind.data.produtos.length === 0) redirect('/')

    const prod = prodFind.data.produtos[0] as any

    const product: Products = {
        id: `${prod.codbarra}`,
        productName: prod.descricao,
        slug: '',
        estoque: prod.qtddisponivel,
        prices: { price: prod.valorminimo, promo: prod.valor },
        image: await getProductImageKey(prod.descricao),
        code: prod.codbarra,
        type: 'abracadeiras',
        sells: 0,
        details: { marca: prod.fabricante },
        needsRestock: false
    }

    const prices = product.prices as { promo: number; price: number }
    const details = product.details as { marca: string }

    return (
        <section className={`flex_container`}>
            <nav className={`${styles.info_nav} flex_container`}>
                <p>
                    <Link href={`/`}>
                        <span>Paulo Construções</span>
                    </Link>{' '}
                    » <span>{product.productName}</span>
                </p>
            </nav>

            <div className={`${styles.product_container} flex_container clear`}>
                <div className={`${styles.image_container} flex_container column clear`}>
                    <Image
                        src={product.image ?? '/images/default_product.png'}
                        width={360}
                        height={360}
                        alt={`Produto ${product.productName}`}
                        style={{ objectFit: 'cover' }}
                    />
                    <p>Imagem Ilustrativa</p>
                </div>

                <div className={`${styles.info_container}`}>
                    <h1>{product.productName}</h1>

                    <div className={`${styles.share} flex_container clear`}>
                        <ShareButton type='copy' />
                        <ShareButton
                            type='whatsapp'
                            data={{ name: product.productName }}
                        />
                    </div>

                    <p className={styles.stock}>
                        {product.estoque > 0 && (
                            <>
                                {product.estoque} unidade
                                {product.estoque === 1 ? '' : 's'} em estoque
                            </>
                        )}
                        {product.estoque === 0 && <>Sem estoque!</>}
                    </p>

                    <div className={styles.details}>
                        <p>Código: {product.code}</p>
                        {details.marca && (
                            <p>Marca: {details.marca.toUpperCase()}</p>
                        )}
                    </div>

                    <div className={styles.price}>
                        {prices.promo && (
                            <>
                                <p className={styles.ini}>
                                    De:{' '}
                                    <span>
                                        {formatCurrencyWithLeadingZero(
                                            prices.promo,
                                        )}
                                    </span>
                                </p>
                                <p className={styles.actual}>
                                    Por:{' '}
                                    <span>
                                        {formatCurrencyWithLeadingZero(
                                            prices.price,
                                        )}
                                    </span>
                                </p>
                            </>
                        )}
                        {!prices.promo && (
                            <>
                                <p className={styles.actual}>
                                    por:{' '}
                                    <span>
                                        {formatCurrencyWithLeadingZero(
                                            prices.price,
                                        )}
                                    </span>
                                </p>
                            </>
                        )}

                        <CheckoutActions product={product} />
                    </div>
                </div>
            </div>
        </section>
    );
}
