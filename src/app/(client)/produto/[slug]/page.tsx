import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import styles from './productpage.module.css';
import { CategorieMap, getSignedImage } from '@/components/MainPage/ProductsContainer';
import Link from 'next/link';
import Image from 'next/image';
import ShareButton from '@/components/ProductPage/share';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import { Prices } from '@/types/product';
import CheckoutActions from './client';

export default async function ProductPage({
    params,
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;

    const product = await prisma.products.findUnique({
        where: { slug },
    });
    if (!product) redirect('/');

    const signedImage = await getSignedImage(product.image)

    const details = product.details as { marca: string | null };
    const prices = product.prices as Prices;

    return (
        <section className={`flex_container`}>
            <nav className={`${styles.info_nav} flex_container`}>
                <p>
                    <Link href={`/`}>
                        <span>Paulo Construções</span>
                    </Link>{' '}
                    »{' '}
                    <Link href={`/categoria/${product.type}`}>
                        <span>{CategorieMap[product.type].title}</span>
                    </Link>{' '}
                    » <span>{product.productName}</span>
                </p>
            </nav>

            <div className={`${styles.product_container} flex_container clear`}>
                <div className={`${styles.image_container}`}>
                    <Image
                        src={signedImage ?? '/images/default_product.png'}
                        width={360}
                        height={360}
                        alt={`Produto ${product.productName}`}
                        style={{ objectFit: 'cover' }}
                    />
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
                        <p>Categoria: {CategorieMap[product.type].title}</p>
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
