import ClientSearch from '@/components/MainPage/ClientSearch';
import styles from './page.module.css';
import ProductsContainer from '@/components/MainPage/ProductsContainer';
import MainHeader from '@/components/Header';
import { HistoryContainer } from '@/components/MainPage/ProductsContainer/clientside';
import Footer from '@/components/Footer';
import type { Metadata } from 'next';
import { jsonLdString, storeJsonLd } from '@/lib/seo';

export const metadata: Metadata = {
    alternates: { canonical: '/' },
};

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
                        <h1>Materiais de construção em Timbaúba - PE</h1>
                        <p>
                            Ferramentas, tintas, material elétrico, hidráulico e
                            acabamento para sua obra ou reforma. Compre online
                            ou visite a Paulo Construções na Praça Prof. José
                            Mendes, 54 - Timbaúba.
                        </p>
                    </div>

                    <div className={styles.product_roll}>
                        <ProductsContainer categorie='bestseller' />
                        <HistoryContainer />
                    </div>
                </section>

                <Footer />
            </div>
        </main>
    );
}
