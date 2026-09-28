import { CategorieMap, Product } from '@/components/MainPage/ProductsContainer';
import Link from 'next/link';
import pStyles from '../../produto/[slug]/productpage.module.css';
import mStyles from '@/components/MainPage/ProductsContainer/ProductsContainer.module.css';
import ClientSearch from '@/components/MainPage/ClientSearch';
import { prisma } from '@/lib/prisma';

export default async function ({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ search?: string }>;
}) {
    const { id } = await params;
    const { search } = await searchParams;

    const parseId = id as 'encanamento' | 'ferramentas';

    const products = await prisma.products.findMany({
        where: {
            type: parseId,
            ...(search
                ? {
                      productName: {
                          contains: search,
                          mode: 'insensitive',
                      },
                  }
                : {}),
        },
    });

    return (
        <section className={`flex_container column clear`}>
            <nav className={`${pStyles.info_nav} flex_container`}>
                <p>
                    <Link href={`/`}>
                        <span>Paulo Construções</span>
                    </Link>{' '}
                    » <span>{CategorieMap[parseId].title}</span>
                </p>
            </nav>

            <ClientSearch />

            <article className={`${mStyles.container}`}>
                <header>
                    <h4>{CategorieMap[parseId].title}</h4>
                </header>

                <section
                    style={{ marginTop: '1vh' }}
                    className={mStyles.gridContainer}
                >
                    {products.map((item) => (
                        <Product data={item} key={item.id} />
                    ))}
                </section>
            </article>
        </section>
    );
}
