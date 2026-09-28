import MainHeader from '@/components/Header';
import MainSidebar from '@/components/Sidebar';
import styles from './page.module.css';

export default function ClientLayout({ children }: LayoutProps<'/'>) {
    return (
        <>
            <main>
                <MainHeader />
                <MainSidebar />

                <div className={`${styles.data_section}`}>{children}</div>
            </main>
        </>
    );
}
