import { prisma } from '@/lib/prisma';
import styles from './ProductsContainer.module.css';
import { Products } from '@/generated/prisma/client';
import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { getProductImageKey } from '@/lib/lojabd';
import { getRankedGroupProducts, groupHref, groupTitle } from '@/lib/groups';
import { MAX_PRODUCTS, Product } from '.';

/** Até MAX_PRODUCTS produtos do grupo (vendidos > com estoque > resto). */
async function getGroupProducts(grupo: string): Promise<Products[]> {
    const top = (await getRankedGroupProducts(grupo)).slice(0, MAX_PRODUCTS);

    return Promise.all(
        top.map(
            async (produto): Promise<Products> => ({
                id: String(produto.coditem ?? produto.codbarra),
                productName: produto.descricao,
                slug: '',
                estoque: 1,
                prices: { price: produto.valorminimo },
                image: await getProductImageKey(
                    String(produto.codbarra),
                    produto.descricao,
                    produto.grupo ?? null,
                ),
                code: String(produto.codbarra),
                details: {},
                type: 'ferramentas',
                needsRestock: false,
                sells: produto.sells,
            }),
        ),
    );
}

/** Uma lista por grupo escolhido no admin (Página inicial > Listas por grupo). */
export default async function GroupContainers() {
    await connection();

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
