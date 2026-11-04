import ClientSearch from '@/components/MainPage/ClientSearch';
import styles from './page.module.css';
import ProductsContainer from '@/components/MainPage/ProductsContainer';
import MainHeader from '@/components/Header';
import { HistoryContainer } from '@/components/MainPage/ProductsContainer/clientside';
import Footer from '@/components/Footer';

export default function MainPage() {
    return (
        <main>
            <MainHeader />

            <div className={`${styles.data_section}`}>
                <section>
                    <ClientSearch />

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
