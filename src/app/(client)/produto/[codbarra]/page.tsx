import { notFound } from 'next/navigation';
import styles from './productpage.module.css';
import Link from 'next/link';
import Image from 'next/image';
import ShareButton from '@/components/ProductPage/share';
import { formatCurrencyWithLeadingZero } from '@/utils/conveters';
import CheckoutActions from './client';
import {
    getProductImageKey,
    normalizeGroupName,
    QueryBarCodeCached,
} from '@/lib/lojabd';
import { groupHref, groupTitle } from '@/lib/groups';
import { Products } from '@/generated/prisma/client';
import ProductHistory from './history';
import Recommendations from './recommendations';
import type { Metadata } from 'next';
import { cache } from 'react';
import { isValidProductId } from '@/utils/security';
import { formatQuantity, normalizeUnit, priceSuffix } from '@/utils/units';
import { absoluteUrl, jsonLdString, SITE_URL, STORE } from '@/lib/seo';

// PERFORMANCE: ISR. Cada produto é gerado na primeira visita e servido do
// cache (CDN) por 60s; depois é regerado em segundo plano. Antes cada visita
// (e cada robô do Google) executava a função e consultava a API.
// O estoque mostrado pode ter até ~1 min de atraso, mas adicionar ao
// carrinho / comprar sempre confere o estoque atual (verifyQuant).
export const revalidate = 60;
export function generateStaticParams() {
    return [];
}

// cache(): generateMetadata e a página usam o mesmo resultado na mesma
// requisição, sem consultar a API da loja duas vezes.
const getProduct = cache(async (codbarra: string) => {
    if (!isValidProductId(codbarra)) return null;

    const prodFind = await QueryBarCodeCached({ key: codbarra });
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
    // Produto inexistente: a página responde 404 (notFound) e não é indexada.
    if (!prod) return { robots: { index: false, follow: true } };

    const name = cleanName(prod.descricao);
    const marca = prod.fabricante ? ` ${String(prod.fabricante).trim()}` : '';
    const path = `/produto/${encodeURIComponent(prod.codbarra)}`;
    // O template do layout adiciona " | Paulo Construções" ao final.
    const title = name;
    const fullTitle = `${name} | Paulo Construções`;
    const description = `Compre ${name}${marca} na Paulo Construções em Timbaúba - PE. À vista: ${formatCurrencyWithLeadingZero(prod.valorminimo)} | Cartão: ${formatCurrencyWithLeadingZero(prod.valor)}. Peça online ou retire na loja.`;

    // Rota fixa da própria loja (o link assinado do S3 expira e o WhatsApp
    // pode buscar a imagem depois). Ver ./og/route.ts.
    const image = {
        url: `${path}/og`,
        width: 512,
        height: 512,
        alt: name,
    };

    return {
        title,
        description,
        keywords: [
            name,
            `${name} Timbaúba`,
            'material de construção Timbaúba',
            STORE.name,
        ],
        alternates: { canonical: path },
        openGraph: {
            title: fullTitle,
            description,
            url: path,
            siteName: STORE.name,
            type: 'website',
            locale: 'pt_BR',
            images: [image],
        },
        twitter: {
            card: 'summary',
            title: fullTitle,
            description,
            images: [image.url],
        },
    };
}

const cleanName = (value: unknown) =>
    String(value ?? '')
        .replace(/\*$/, '')
        .trim();

/** JSON-LD de produto: permite ao Google mostrar preço e estoque na busca. */
function productJsonLd(prod: any) {
    const name = cleanName(prod.descricao);
    const path = `/produto/${encodeURIComponent(prod.codbarra)}`;
    const url = absoluteUrl(path);
    const gtin = String(prod.codbarra);
    // Validade do preço: 30 dias (exigido/recomendado pelo Google).
    const priceValidUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

    return {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Product',
                '@id': `${url}#produto`,
                name,
                description: `${name}${prod.fabricante ? ` - ${prod.fabricante}` : ''}. Disponível na Paulo Construções, loja de materiais de construção em Timbaúba - PE.`,
                image: [absoluteUrl(`${path}/og`)],
                sku: gtin,
                // Códigos de barras EAN/GTIN têm 8, 12, 13 ou 14 dígitos.
                ...(/^(\d{8}|\d{12,14})$/.test(gtin) ? { gtin } : {}),
                ...(prod.fabricante
                    ? {
                          brand: {
                              '@type': 'Brand',
                              name: String(prod.fabricante).trim(),
                          },
                      }
                    : {}),
                offers: {
                    '@type': 'Offer',
                    url,
                    priceCurrency: 'BRL',
                    price: Number(prod.valorminimo).toFixed(2),
                    priceValidUntil,
                    itemCondition: 'https://schema.org/NewCondition',
                    availability:
                        Number(prod.qtddisponivel) > 0
                            ? 'https://schema.org/InStock'
                            : 'https://schema.org/OutOfStock',
                    seller: { '@id': `${SITE_URL}/#loja` },
                },
            },
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    {
                        '@type': 'ListItem',
                        position: 1,
                        name: STORE.name,
                        item: SITE_URL,
                    },
                    { '@type': 'ListItem', position: 2, name, item: url },
                ],
            },
        ],
    };
}

export default async function ProductPage({
    params,
}: {
    params: Promise<{ codbarra: string }>;
}) {
    const { codbarra } = await params;

    const prod = await getProduct(codbarra);
    if (!prod) notFound();

    const product: Products = {
        id: `${prod.codbarra}`,
        productName: prod.descricao,
        slug: '',
        estoque: prod.qtddisponivel,
        prices: { price: prod.valorminimo, promo: prod.valor },
        image: await getProductImageKey(
            prod.codbarra,
            prod.descricao,
            prod.grupo ?? null,
        ),
        code: prod.codbarra,
        type: 'abracadeiras',
        sells: 0,
        details: { marca: prod.fabricante, unidade: normalizeUnit(prod.unidade) },
        needsRestock: false,
    };

    const prices = product.prices as { promo: number; price: number };
    const details = product.details as { marca: string };
    const unit = normalizeUnit(prod.unidade);
    // Grupo do produto (link para ver os outros produtos do grupo).
    const grupo = normalizeGroupName(prod.grupo);
    const displayName = cleanName(product.productName);

    return (
        <section className={styles.page}>
            <script
                type='application/ld+json'
                dangerouslySetInnerHTML={{
                    __html: jsonLdString(productJsonLd(prod)),
                }}
            />

            <ProductHistory codbarra={codbarra} />

            <nav aria-label='Você está em' className={styles.info_nav}>
                <Link href='/'>Início</Link>
                <span aria-hidden='true'>›</span>
                <span>{displayName}</span>
            </nav>

            <div className={styles.product_container}>
                <div className={styles.image_container}>
                    <img
                        src={product.image ?? '/images/default_product.png'}
                        width={360}
                        height={360}
                        alt={`Produto ${product.productName}`}
                        style={{ objectFit: 'cover' }}
                    />
                    <p>Imagem ilustrativa</p>
                </div>

                <div className={styles.info_container}>
                    <div className={styles.badges}>
                        {product.estoque > 0 ? (
                            <span className={styles.stock}>
                                {formatQuantity(product.estoque, unit)} em
                                estoque
                            </span>
                        ) : (
                            <span
                                className={`${styles.stock} ${styles.no_stock}`}
                            >
                                Sem estoque!
                            </span>
                        )}
                        {unit !== 'UN' && (
                            <span className={styles.unit}>
                                {unit === 'KG'
                                    ? 'Vendido por quilo (kg)'
                                    : 'Vendido por metro (m)'}
                            </span>
                        )}
                    </div>

                    <h1>{displayName}</h1>

                    <div className={styles.details}>
                        {grupo && (
                            <p>
                                Grupo:{' '}
                                <Link href={groupHref(grupo)}>
                                    {groupTitle(grupo)}
                                </Link>
                            </p>
                        )}
                        <p>Código: {product.code}</p>
                    </div>

                    <div className={styles.price}>
                        <div className={styles.actual}>
                            <p>À vista no Pix · menor preço</p>
                            <span>
                                {formatCurrencyWithLeadingZero(prices.price)}
                                <small>{priceSuffix(unit)}</small>
                            </span>
                        </div>
                        {prices.promo !== prices.price && (
                            <div className={styles.ini}>
                                <p>No cartão</p>
                                <span>
                                    {formatCurrencyWithLeadingZero(
                                        prices.promo,
                                    )}
                                    <small>{priceSuffix(unit)}</small>
                                </span>
                            </div>
                        )}
                    </div>

                    <CheckoutActions product={product} />

                    <div className={styles.share}>
                        <ShareButton type='copy' />
                        <ShareButton
                            type='whatsapp'
                            data={{
                                name: displayName,
                            }}
                        />
                    </div>
                </div>
            </div>

            <div className={styles.help}>
                <div>
                    <strong>Retire na loja</strong>
                    <span>Sem frete, na Praça Prof. José Mendes, 54</span>
                </div>
                <div>
                    <strong>Entrega</strong>
                    <span>A loja informa o frete antes de você pagar</span>
                </div>
                <div>
                    <strong>Dúvidas?</strong>
                    <a
                        href='https://wa.me/5581992588252'
                        target='_blank'
                        rel='noopener noreferrer'
                    >
                        Pergunte no WhatsApp
                    </a>
                </div>
            </div>

            <Recommendations codbarra={codbarra} />
        </section>
    );
}
