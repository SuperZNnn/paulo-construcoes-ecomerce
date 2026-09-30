import ClientSearch from '@/components/MainPage/ClientSearch';
import styles from './page.module.css';
import ProductsContainer from '@/components/MainPage/ProductsContainer';
import MainHeader from '@/components/Header';
import MainSidebar from '@/components/Sidebar';

export default function MainPage() {
    return (
        <main>
            <MainHeader />
            <MainSidebar />

            <div className={`${styles.data_section}`}>
                <section>
                    <ClientSearch />

                    <div className={styles.product_roll}>
                        <ProductsContainer categorie='bestseller' />
                        <ProductsContainer categorie='ferramentas' />
                        <ProductsContainer categorie='encanamento' />
                        <ProductsContainer categorie='encanamento' />
                    </div>
                </section>
            </div>
        </main>
    );
}
