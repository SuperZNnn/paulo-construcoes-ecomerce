import ClientSearch from '@/components/MainPage/ClientSearch';
import styles from './page.module.css';
import ProductsContainer from '@/components/MainPage/ProductsContainer';

export default function MainPage() {
    return (
        <section>
            <ClientSearch />

            <div className={styles.product_roll}>
                <ProductsContainer categorie='bestseller' />
                <ProductsContainer categorie='ferramentas' />
                <ProductsContainer categorie='ferramentas' />
            </div>
        </section>
    );
}
