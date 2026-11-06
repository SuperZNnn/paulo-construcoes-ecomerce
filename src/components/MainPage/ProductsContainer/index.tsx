import { prisma } from '@/lib/prisma';
import styles from './ProductsContainer.module.css';
import Image from 'next/image';
import { Products } from '@/generated/prisma/client';
import { Prices } from '@/types/product';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import { Suspense } from 'react';
import Link from 'next/link';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getProductImageKey, QueryBarCode } from '@/lib/lojabd';

type Categorie = 'bestseller' | 'ferramentas' | 'encanamento';

export const getSignedImage = async (
    image: string | null,
    noPref?: boolean,
) => {
    if (noPref && image) {
        const signedImage = await getSignedUrl(
            s3,
            new GetObjectCommand({
                Bucket: process.env.AWS_BUCKET_NAME!,
                Key: image,
            }),
        );

        return signedImage;
    }

    if (image?.startsWith('AWS__')) {
        const signedImage = await getSignedUrl(
            s3,
            new GetObjectCommand({
                Bucket: process.env.AWS_BUCKET_NAME!,
                Key: image.replace('AWS__', ''),
            }),
        );

        return signedImage;
    }

    return null;
};

export const CategorieMap = {
    bestseller: { title: 'OS MAIS VENDIDOS', to: '/bestsellers' },
    ferramentas: { title: 'Ferramentas', to: '/categoria/ferramentas' },
    encanamento: { title: 'Encanamento', to: '/categoria/encanamento' },
    eletrica: { title: 'Eletrica', to: '/categoria/eletrica' },
    tintas: { title: 'Tintas', to: '/categoria/tintas' },
};

const s3 = new S3Client({
    region: process.env.AWS_REGION!,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
});

export default async function ProductsContainer({
    categorie,
}: {
    categorie: Categorie;
}) {
    return (
        <Suspense fallback={<LoadingComponent categorie={categorie} />}>
            <FullComponent categorie={categorie} />
        </Suspense>
    );
}

const LoadingComponent = ({ categorie }: { categorie: Categorie }) => {
    return (
        <article
            className={`${styles.container} ${categorie === 'bestseller' ? styles.bestseller : ''}`}
        >
            <header>
                <h4>{CategorieMap[categorie].title}</h4>
                <a href={CategorieMap[categorie].to}>Ver mais</a>
            </header>

            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <div className={styles.scroller}>
                    {Array.from({ length: 6 }, (_, index) => (
                        <Product key={index} suspense />
                    ))}
                </div>
            </section>
        </article>
    );
};

const FullComponent = async ({ categorie }: { categorie: Categorie }) => {
    let products = await prisma.products.findMany({
        take: 6,
        where: { type: 'ferramentas' },
        orderBy: {
            sells: 'desc',
        },
    });

    let hasChanges = false;
    // Grupo de cada produto (vindo da API), para a imagem de grupo.
    const groups = new Map<string, string | null>();

    for (const item of products) {
        const barcodeResult = (await QueryBarCode({
            key: item.code || item.id,
        })) as { success: boolean; data: any };

        if (barcodeResult?.success) {
            groups.set(
                item.id,
                barcodeResult.data?.produtos?.[0]?.grupo ?? null,
            );
        }

        // Integridade: antes, se a API interna caísse (erro/timeout), TODOS os
        // produtos eram reclassificados no banco a cada renderização. Agora só
        // altera quando a API respondeu com sucesso e o produto não existe.
        if (
            barcodeResult?.success &&
            (!barcodeResult.data?.produtos ||
                barcodeResult.data.produtos.length !== 1)
        ) {
            await prisma.products.update({
                where: { id: item.id },
                data: { type: 'encanamento' },
            });

            hasChanges = true;
        }
    }

    if (hasChanges) {
        products = await prisma.products.findMany({
            take: 6,
            where: { type: 'ferramentas' },
            orderBy: {
                sells: 'desc',
            },
        });
    }

    // Usa a mesma regra do resto da loja: imagem própria do produto
    // (pelo código de barras) > imagem do grupo > imagem do pattern.
    const mappedProducts = await Promise.all(
        products.map(async (item) => ({
            ...item,
            image: await getProductImageKey(
                item.code,
                item.productName,
                groups.get(item.id),
            ),
        })),
    );

    return (
        <article
            className={`${styles.container} ${categorie === 'bestseller' ? styles.bestseller : ''}`}
        >
            <header>
                <h4>{CategorieMap[categorie].title}</h4>
            </header>

            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <div className={styles.scroller}>
                    {mappedProducts.map((item) => (
                        <Product data={item} key={item.id} />
                    ))}
                </div>
            </section>
        </article>
    );
};

export const Product = ({
    data,
    suspense,
}: {
    data?: Products;
    suspense?: boolean;
}) => {
    return (
        <>
            {!suspense && data && (
                <Link
                    href={`/produto/${data.code}`}
                    style={{ display: 'block', flexShrink: 0 }}
                >
                    <article
                        className={`${styles.product} flex_container between column clear`}
                    >
                        <Image
                            src={data.image ?? '/images/default_product.png'}
                            width={128}
                            height={128}
                            alt={`Produto ${data.productName}`}
                        />

                        <h3>{data.productName}</h3>

                        <p>
                            {formatCurrencyWithLeadingZero(
                                (data.prices as Prices).price,
                            )}
                        </p>

                        <p className={styles.code}>
                            cod: {data.code}
                        </p>
                    </article>
                </Link>
            )}

            {suspense && (
                <article
                    className={`${styles.product} flex_container between column clear`}
                >
                    <div className={`${styles.suspense} flex_container`}>
                        <div className={styles.loader} />
                    </div>
                </article>
            )}
        </>
    );
};
