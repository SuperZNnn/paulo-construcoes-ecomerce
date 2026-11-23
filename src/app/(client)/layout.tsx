import MainHeader from '@/components/Header';
import Footer from '@/components/Footer';
import styles from '../page.module.css';

export default function ClientLayout({ children }: LayoutProps<'/'>) {
    return (
        <>
            <main>
                <MainHeader />

                <div className={`${styles.data_section} page_container`}>
                    {children}
                </div>

                <Footer />
            </main>
        </>
    );
}
