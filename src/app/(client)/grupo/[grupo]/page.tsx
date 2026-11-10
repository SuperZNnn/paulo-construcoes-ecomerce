import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ClientSearch from '@/components/MainPage/ClientSearch';
import { normalizeGroupName } from '@/lib/lojabd';
import { getRankedGroupProducts, groupHref, groupTitle } from '@/lib/groups';
import styles from '../../search/searchpage.module.css';
import { ProductResult, withImages } from '../../search/productresult';

type Params = Promise<{ grupo: string }>;

// PERFORMANCE: ISR — gerada na 1ª visita e servida do cache por 60s.
export const revalidate = 60;
export function generateStaticParams() {
    return [];
}

/** Nome do grupo vindo da URL, normalizado (ou '' se inválido). */
async function readGroup(params: Params): Promise<string> {
    const { grupo } = await params;

    let decoded = grupo;
    try {
        decoded = decodeURIComponent(grupo);
    } catch {}

    const name = normalizeGroupName(decoded);
    return name.length <= 80 ? name : '';
}

export async function generateMetadata({
    params,
}: {
    params: Params;
}): Promise<Metadata> {
    const grupo = await readGroup(params);
    if (!grupo) return {};

    return {
        title: groupTitle(grupo),
        alternates: { canonical: groupHref(grupo) },
    };
}

export default async function GroupPage({ params }: { params: Params }) {
    const grupo = await readGroup(params);
    if (!grupo) notFound();

    // Mesma ordem dos containers: vendidos > com estoque > resto.
    const ranked = await getRankedGroupProducts(grupo);
    if (ranked.length === 0) notFound();
    const products = await withImages(ranked);

    return (
        <section>
            <ClientSearch />

            <h1
                style={{
                    fontFamily: 'var(--font-sansation)',
                    marginTop: '1vh',
                }}
            >
                {groupTitle(grupo)}
            </h1>

            <div className={`${styles.list_container} flex_container`}>
                {products.map((item) => (
                    <ProductResult key={item.coditem} data={item} />
                ))}
            </div>
        </section>
    );
}
