import { prisma } from '@/lib/prisma';
import styles from './ProductsContainer.module.css';
import Carousel from './carousel';
import { Products } from '@/generated/prisma/client';
import { Prices } from '@/types/product';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import { normalizeUnit, priceSuffix, unitFromDetails } from '@/utils/units';
import { Suspense } from 'react';
import Link from 'next/link';
import { getProductImageKeys, QueryBarCodeCached } from '@/lib/lojabd';
import { getMostrarMaisVendidos } from '@/lib/loja';
import StockBadge from '@/components/StockBadge';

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
        select: { codbarra: true },
    });
    return bestSellers.map((item) => item.codbarra);
}

export const CategorieMap = {
    bestseller: { title: 'Ofertas da semana', to: '/bestsellers' },
    maisvendidos: { title: 'Mais vendidos', to: '/' },
    ferramentas: { title: 'Ferramentas', to: '/categoria/ferramentas' },
    encanamento: { title: 'Encanamento', to: '/categoria/encanamento' },
    eletrica: { title: 'Eletrica', to: '/categoria/eletrica' },
    tintas: { title: 'Tintas', to: '/categoria/tintas' },
};

export default async function ProductsContainer({
    categorie,
}: {
    categorie: Categorie;
}) {
    // "Mais vendidos" pode ser ocultado no admin (switch no dashboard,
    // LOJA_TOGGLE). Checado antes do Suspense para não piscar o skeleton.
    if (categorie === 'maisvendidos') {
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
        <article className={containerClass(categorie)}>
            <header>
                <h4>{CategorieMap[categorie].title}</h4>
            </header>

            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <Carousel label={CategorieMap[categorie].title}>
                    {Array.from({ length: 10 }, (_, index) => (
                        <Product key={index} suspense />
                    ))}
                </Carousel>
            </section>
        </article>
    );
};

const FullComponent = async ({ categorie }: { categorie: Categorie }) => {
    // PERFORMANCE: a página inicial agora é ISR (ver app/page.tsx), então
    // isto roda no máximo 1x por minuto, e não a cada visita. As alterações
    // feitas no admin aparecem em até 1 minuto.
    const codes = await getContainerCodes(categorie);

    const found = await Promise.all(
        codes.map(async (codbarra) => {
            const res = await QueryBarCodeCached({ key: codbarra }).catch(
                () => null,
            );
            const produto = res?.success ? res.data?.produtos?.[0] : null;
            return produto ? { codbarra, produto } : null;
        }),
    );
    const valid = found.filter((f) => f !== null);

    // Mesma regra do resto da loja: imagem própria > grupo > pattern.
    // Um lote só (antes: até 3 queries por produto).
    const images = await getProductImageKeys(
        valid.map(({ codbarra, produto }) => ({
            codbarra: produto.codbarra ?? codbarra,
            descricao: produto.descricao,
            grupo: produto.grupo ?? null,
        })),
    );

    const mappedProducts = valid.map(
        ({ codbarra, produto }, i): Products => ({
            id: String(produto.codItem ?? codbarra),
            productName: produto.descricao,
            slug: '',
            estoque: Number(produto.qtddisponivel) || 0,
            prices: { price: produto.valorminimo },
            image: images[i],
            code: String(produto.codbarra ?? codbarra),
            details: { unidade: normalizeUnit(produto.unidade) },
            type: 'ferramentas',
            needsRestock: false,
            sells: 0,
        }),
    );

    // Nada configurado no admin (ou nenhum encontrado): esconde o container.
    if (mappedProducts.length === 0) return null;

    return (
        <article className={containerClass(categorie)}>
            <header>
                <h4>{CategorieMap[categorie].title}</h4>
            </header>

            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <Carousel label={CategorieMap[categorie].title}>
                    {mappedProducts.map((item) => (
                        <Product data={item} key={item.id} />
                    ))}
                </Carousel>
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
                    className={styles.product_link}
                >
                    <article
                        className={`${styles.product} flex_container between column clear`}
                    >
                        <div className={styles.image_wrap}>
                            <img
                                src={data.image ?? '/images/default_product.png'}
                                width={128}
                                height={128}
                                alt={`Produto ${data.productName}`}
                            />
                            <StockBadge stock={data.estoque} />
                        </div>

                        <h3>{data.productName}</h3>

                        <p className={styles.code}>cod: {data.code}</p>

                        <p className={styles.price_label}>À vista no Pix</p>
                        <p className={styles.price}>
                            {formatCurrencyWithLeadingZero(
                                (data.prices as Prices).price,
                            )}
                            <small>
                                {priceSuffix(unitFromDetails(data.details))}
                            </small>
                        </p>

                        <span className={styles.see}>Ver produto</span>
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
