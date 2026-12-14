import { normalizeUnit } from '@/utils/units';
import { prisma } from '@/lib/prisma';
import styles from './ProductsContainer.module.css';
import Carousel from './carousel';
import { Products } from '@/generated/prisma/client';
import { Suspense } from 'react';
import Link from 'next/link';
import { getProductImageKeys } from '@/lib/lojabd';
import { getRankedGroupProducts, groupHref, groupTitle } from '@/lib/groups';
import { MAX_PRODUCTS, Product } from '.';

/** Até MAX_PRODUCTS produtos do grupo (vendidos > com estoque > resto). */
async function getGroupProducts(grupo: string): Promise<Products[]> {
    const top = (await getRankedGroupProducts(grupo)).slice(0, MAX_PRODUCTS);

    const images = await getProductImageKeys(
        top.map((produto) => ({
            codbarra: String(produto.codbarra),
            descricao: produto.descricao,
            grupo: produto.grupo ?? null,
        })),
    );

    return top.map(
        (produto, i): Products => ({
            id: String(produto.coditem ?? produto.codbarra),
            productName: produto.descricao,
            slug: '',
            estoque: Number(produto.qtddisponivel) || 0,
            prices: { price: produto.valorminimo },
            image: images[i],
            code: String(produto.codbarra),
            details: { unidade: normalizeUnit(produto.unidade) },
            type: 'ferramentas',
            needsRestock: false,
            sells: produto.sells,
        }),
    );
}

/** Uma lista por grupo escolhido no admin (Página inicial > Listas por grupo). */
export default async function GroupContainers() {
    const orderBy = [
        { position: 'asc' as const },
        { createdAt: 'asc' as const },
    ];

    // `displayName` é coluna nova: se o banco ainda não tiver ela (antes do
    // `prisma db push`), a página não quebra — mostra o nome do grupo.
    const groups: { id: string; grupo: string; displayName?: string | null }[] =
        await prisma.homeGroup
            .findMany({
                orderBy,
                select: { id: true, grupo: true, displayName: true },
            })
            .catch(() =>
                prisma.homeGroup.findMany({
                    orderBy,
                    select: { id: true, grupo: true },
                }),
            );

    return groups.map((group) => (
        <Suspense
            key={group.id}
            fallback={
                <GroupLoading
                    grupo={group.grupo}
                    displayName={group.displayName}
                />
            }
        >
            <GroupContainer
                grupo={group.grupo}
                displayName={group.displayName}
            />
        </Suspense>
    ));
}

type GroupProps = { grupo: string; displayName?: string | null };

/** Título: o "Nome na loja" definido no admin, ou o nome do grupo. */
const GroupHeader = ({ grupo, displayName }: GroupProps) => (
    <header>
        <h4>{displayName?.trim() || groupTitle(grupo)}</h4>
        <Link prefetch={false} href={groupHref(grupo)} className={styles.see_all}>
            Ver todo o grupo
        </Link>
    </header>
);

const GroupLoading = ({ grupo, displayName }: GroupProps) => (
    <article className={styles.container}>
        <GroupHeader grupo={grupo} displayName={displayName} />
        <section style={{ marginTop: '1vh' }} className={styles.gridContainer}>
            <Carousel label={displayName?.trim() || groupTitle(grupo)}>
                {Array.from({ length: 10 }, (_, index) => (
                    <Product key={index} suspense />
                ))}
            </Carousel>
        </section>
    </article>
);

const GroupContainer = async ({ grupo, displayName }: GroupProps) => {
    const products = await getGroupProducts(grupo);

    // Grupo sem produtos (ou API fora do ar): esconde o container.
    if (products.length === 0) return null;

    return (
        <article className={styles.container}>
            <GroupHeader grupo={grupo} displayName={displayName} />
            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <Carousel label={displayName?.trim() || groupTitle(grupo)}>
                    {products.map((item) => (
                        <Product data={item} key={item.id} />
                    ))}
                </Carousel>
            </section>
        </article>
    );
};
