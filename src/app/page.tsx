import ClientSearch from '@/components/MainPage/ClientSearch';
import styles from './page.module.css';
import ProductsContainer from '@/components/MainPage/ProductsContainer';
import GroupContainers from '@/components/MainPage/ProductsContainer/groups';
import MainHeader from '@/components/Header';
import { HistoryContainer } from '@/components/MainPage/ProductsContainer/clientside';
import Footer from '@/components/Footer';
import type { Metadata } from 'next';
import { jsonLdString, storeJsonLd } from '@/lib/seo';

export const metadata: Metadata = {
    alternates: { canonical: '/' },
};

// PERFORMANCE: página gerada no máximo 1x por minuto e servida do cache
// (CDN) para todos os visitantes. Antes cada visita executava uma função
// com dezenas de queries e chamadas à API da loja.
export const revalidate = 60;

export default function MainPage() {
    return (
        <main>
            {/* Dados estruturados: loja local + busca do site (Google) */}
            <script
                type='application/ld+json'
                dangerouslySetInnerHTML={{
                    __html: jsonLdString(storeJsonLd()),
                }}
            />

            <MainHeader />

            <div className={`${styles.data_section}`}>
                <section>
                    <ClientSearch />

                    <div className={styles.intro}>
                        <h1 style={{ fontFamily: 'var(--font-sansation)' }}>Materiais de construção em Timbaúba - PE</h1>
                        <p style={{ fontFamily: 'var(--font-inter)' }}>
                            Ferramentas, tintas, material elétrico, hidráulico e
                            acabamento para sua obra ou reforma. Compre online
                            ou visite a Paulo Construções na Praça Prof. José
                            Mendes, 54 - Timbaúba.
                        </p>
                    </div>

                    <div className={styles.product_roll}>
                        <ProductsContainer categorie='bestseller' />
                        <HistoryContainer />
                        <ProductsContainer categorie='maisvendidos' />
                        <GroupContainers />
                    </div>
                </section>

                <Footer />
            </div>
        </main>
    );
}
