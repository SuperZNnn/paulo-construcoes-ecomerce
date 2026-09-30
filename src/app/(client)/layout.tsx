import MainHeader from '@/components/Header';
import styles from '../page.module.css';

export default function ClientLayout({ children }: LayoutProps<'/'>) {
    return (
        <>
            <main>
                <MainHeader />

                <div
                    className={`${styles.data_section}`}
                    style={{ width: '100%', left: '0' }}
                >
                    {children}
                </div>
            </main>
        </>
    );
}
