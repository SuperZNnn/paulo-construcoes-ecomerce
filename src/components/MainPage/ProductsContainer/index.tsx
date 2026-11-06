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
import { connection } from 'next/server';
import { getMostrarMaisVendidos } from '@/lib/loja';

/** Máximo de produtos exibidos nos containers da página inicial. */
export const MAX_PRODUCTS = 10;

type Categorie = 'bestseller' | 'maisvendidos' | 'ferramentas' | 'encanamento';

/** Classe extra do container (só "Ofertas da semana" tem destaque). */
const containerClass = (categorie: Categorie) =>
    `${styles.container} ${categorie === 'bestseller' ? styles.bestseller : ''}`;

/** Códigos de barras mais vendidos, pelo contador `sells` dos produtos. */
async function getMaisVendidosCodes(): Promise<string[]> {
    const products = await prisma.products.findMany({
        where: { sells: { gt: 0 } },
        orderBy: { sells: 'desc' },
        take: MAX_PRODUCTS,
        select: { code: true },
    });

    return products.map((product) => product.code);
}

/** Códigos de barras exibidos em cada container. */
async function getContainerCodes(categorie: Categorie): Promise<string[]> {
    if (categorie === 'maisvendidos') return getMaisVendidosCodes();

    // Produtos escolhidos no admin (Página inicial > Ofertas da semana).
    const bestSellers = await prisma.bestSeller.findMany({
        take: MAX_PRODUCTS,
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    return bestSellers.map((item) => item.codbarra);
}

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
    bestseller: { title: 'OFERTAS DA SEMANA', to: '/bestsellers' },
    maisvendidos: { title: 'Mais vendidos', to: '/' },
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
    // "Mais vendidos" pode ser ocultado no admin (switch no dashboard,
    // LOJA_TOGGLE). Checado antes do Suspense para não piscar o skeleton.
    if (categorie === 'maisvendidos') {
        await connection();
        if (!(await getMostrarMaisVendidos())) return null;
    }

    return (
        <Suspense fallback={<LoadingComponent categorie={categorie} />}>
            <FullComponent categorie={categorie} />
        </Suspense>
    );
}

const LoadingComponent = ({ categorie }: { categorie: Categorie }) => {
    return (
        <article
            className={containerClass(categorie)}
        >
            <header>
                <h4>{CategorieMap[categorie].title}</h4>
            </header>

            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <div className={styles.scroller}>
                    {Array.from({ length: 10 }, (_, index) => (
                        <Product key={index} suspense />
                    ))}
                </div>
            </section>
        </article>
    );
};

const FullComponent = async ({ categorie }: { categorie: Categorie }) => {
    // Renderiza a cada acesso: a lista é alterada pelo admin (outro app),
    // então não pode ficar congelada no build.
    await connection();

    const codes = await getContainerCodes(categorie);

    const results = await Promise.all(
        codes.map(async (codbarra): Promise<Products | null> => {
            const item = { codbarra };
            const res = (await QueryBarCode({ key: item.codbarra }).catch(
                () => null,
            )) as { success: boolean; data: any } | null;

            const produto = res?.success ? res.data?.produtos?.[0] : null;
            if (!produto) return null;

            return {
                id: String(produto.codItem ?? item.codbarra),
                productName: produto.descricao,
                slug: '',
                estoque: 1,
                prices: { price: produto.valorminimo },
                // Mesma regra do resto da loja: imagem própria > grupo > pattern.
                image: await getProductImageKey(
                    produto.codbarra ?? item.codbarra,
                    produto.descricao,
                    produto.grupo ?? null,
                ),
                code: String(produto.codbarra ?? item.codbarra),
                details: {},
                type: 'ferramentas',
                needsRestock: false,
                sells: 0,
            };
        }),
    );

    const mappedProducts = results.filter((p): p is Products => p !== null);

    // Nada configurado no admin (ou nenhum encontrado): esconde o container.
    if (mappedProducts.length === 0) return null;

    return (
        <article
            className={containerClass(categorie)}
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
