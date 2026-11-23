import { normalizeUnit } from '@/utils/units';
import { prisma } from '@/lib/prisma';
import styles from './ProductsContainer.module.css';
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
            estoque: 1,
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
    const groups = await prisma.homeGroup.findMany({
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });

    return groups.map((group) => (
        <Suspense
            key={group.id}
            fallback={<GroupLoading grupo={group.grupo} />}
        >
            <GroupContainer grupo={group.grupo} />
        </Suspense>
    ));
}

const GroupHeader = ({ grupo }: { grupo: string }) => (
    <header>
        <h4>
            <Link href={groupHref(grupo)} style={{ color: 'inherit' }}>
                Ver tudo em {groupTitle(grupo)}
            </Link>
        </h4>
    </header>
);

const GroupLoading = ({ grupo }: { grupo: string }) => (
    <article className={styles.container}>
        <GroupHeader grupo={grupo} />
        <section style={{ marginTop: '1vh' }} className={styles.gridContainer}>
            <div className={styles.scroller}>
                {Array.from({ length: 10 }, (_, index) => (
                    <Product key={index} suspense />
                ))}
            </div>
        </section>
    </article>
);

const GroupContainer = async ({ grupo }: { grupo: string }) => {
    const products = await getGroupProducts(grupo);

    // Grupo sem produtos (ou API fora do ar): esconde o container.
    if (products.length === 0) return null;

    return (
        <article className={styles.container}>
            <GroupHeader grupo={grupo} />
            <section
                style={{ marginTop: '1vh' }}
                className={styles.gridContainer}
            >
                <div className={styles.scroller}>
                    {products.map((item) => (
                        <Product data={item} key={item.id} />
                    ))}
                </div>
            </section>
        </article>
    );
};
