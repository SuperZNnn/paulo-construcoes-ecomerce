import { redirect } from 'next/navigation';
import styles from './productpage.module.css';
import Link from 'next/link';
import Image from 'next/image';
import ShareButton from '@/components/ProductPage/share';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import CheckoutActions from './client';
import { getProductImageKey, QueryBarCode } from '@/lib/lojabd';
import { Products } from '@/generated/prisma/client';
import ProductHistory from './history';
import type { Metadata } from 'next';
import { cache } from 'react';
import { isValidProductId } from '@/utils/security';

// cache(): generateMetadata e a página usam o mesmo resultado na mesma
// requisição, sem consultar a API da loja duas vezes.
const getProduct = cache(async (codbarra: string) => {
    if (!isValidProductId(codbarra)) return null;

    const prodFind = await QueryBarCode({ key: codbarra });
    if (!prodFind.success || !prodFind.data?.produtos?.length) return null;

    return prodFind.data.produtos[0] as any;
});

export async function generateMetadata({
    params,
}: {
    params: Promise<{ codbarra: string }>;
}): Promise<Metadata> {
    const { codbarra } = await params;
    const prod = await getProduct(codbarra);
    if (!prod) return { title: 'Paulo Construções' };

    const name = String(prod.descricao).replace(/\*$/, '').trim();
    const title = `Paulo Construções | ${name}`;
    const description = `À vista: ${formatCurrencyWithLeadingZero(prod.valorminimo)} | Cartão: ${formatCurrencyWithLeadingZero(prod.valor)}`;

    // Rota fixa da própria loja (o link assinado do S3 expira e o WhatsApp
    // pode buscar a imagem depois). Ver ./og/route.ts.
    const image = {
        url: `/produto/${encodeURIComponent(prod.codbarra)}/og`,
        width: 512,
        height: 512,
        alt: name,
    };

    return {
        title,
        description,
        openGraph: {
            title,
            description,
            url: `/produto/${encodeURIComponent(prod.codbarra)}`,
            siteName: 'Paulo Construções',
            type: 'website',
            locale: 'pt_BR',
            images: [image],
        },
        twitter: {
            card: 'summary',
            title,
            description,
            images: [image.url],
        },
    };
}

export default async function ProductPage({
    params,
}: {
    params: Promise<{ codbarra: string }>;
}) {
    const { codbarra } = await params;

    const prod = await getProduct(codbarra);
    if (!prod) redirect('/');

    const product: Products = {
        id: `${prod.codbarra}`,
        productName: prod.descricao,
        slug: '',
        estoque: prod.qtddisponivel,
        prices: { price: prod.valorminimo, promo: prod.valor },
        image: await getProductImageKey(prod.codbarra, prod.descricao),
        code: prod.codbarra,
        type: 'abracadeiras',
        sells: 0,
        details: { marca: prod.fabricante },
        needsRestock: false,
    };

    const prices = product.prices as { promo: number; price: number };
    const details = product.details as { marca: string };

    return (
        <section className={`flex_container`}>
            <ProductHistory codbarra={codbarra} />

            <nav className={`${styles.info_nav} flex_container`}>
                <p>
                    <Link href={`/`}>
                        <span>Paulo Construções</span>
                    </Link>{' '}
                    » <span>{product.productName.replace(/\*$/, '')}</span>
                </p>
            </nav>

            <div className={`${styles.product_container} flex_container clear`}>
                <div
                    className={`${styles.image_container} flex_container column clear`}
                >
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
                    <h1>{product.productName.replace(/\*$/, '')}</h1>

                    <div className={`${styles.share} flex_container clear`}>
                        <ShareButton type='copy' />
                        <ShareButton
                            type='whatsapp'
                            data={{
                                name: product.productName.replace(/\*$/, ''),
                            }}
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
                        <>
                            {prices.promo !== prices.price && (
                                <p className={styles.ini}>
                                    Cartão:{' '}
                                    <span>
                                        {formatCurrencyWithLeadingZero(
                                            prices.promo,
                                        )}
                                    </span>
                                </p>
                            )}
                            <p className={styles.actual}>
                                A vista:{' '}
                                <span>
                                    {formatCurrencyWithLeadingZero(
                                        prices.price,
                                    )}
                                </span>
                            </p>
                        </>

                        <CheckoutActions product={product} />
                    </div>
                </div>
            </div>
        </section>
    );
}
