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

            <div className={styles.data_section}>
                <section className='page_container'>
                    <div className={styles.intro}>
                        <div className={styles.welcome}>
                            <h1>Materiais de construção em Timbaúba - PE</h1>
                            <p>
                                Ferramentas, tintas, material elétrico,
                                hidráulico e acabamento para sua obra ou
                                reforma. Compre online ou visite a Paulo
                                Construções na Praça Prof. José Mendes, 54 -
                                Timbaúba.
                            </p>
                            <div className={styles.welcome_actions}>
                                <a
                                    href='#produtos'
                                    className={styles.main_action}
                                >
                                    Ver produtos
                                </a>
                                <a
                                    href='https://wa.me/5581992588252'
                                    target='_blank'
                                    rel='noopener noreferrer'
                                    className={styles.second_action}
                                >
                                    Falar no WhatsApp
                                </a>
                            </div>
                        </div>

                        <div className={styles.how_to}>
                            <h2>Como comprar</h2>
                            <ol>
                                <li>
                                    <span className={styles.step_number}>1</span>
                                    <span>
                                        <strong>Escolha os produtos</strong>
                                        <span className={styles.step_text}>
                                            Busque pelo nome ou pelo código de
                                            barras e adicione ao carrinho.
                                        </span>
                                    </span>
                                </li>
                                <li>
                                    <span className={styles.step_number}>2</span>
                                    <span>
                                        <strong>A loja confirma seu pedido</strong>
                                        <span className={styles.step_text}>
                                            Conferimos estoque e frete em até 5
                                            minutos. Você acompanha tudo na
                                            página do pedido.
                                        </span>
                                    </span>
                                </li>
                                <li>
                                    <span className={styles.step_number}>3</span>
                                    <span>
                                        <strong>Pague e receba</strong>
                                        <span className={styles.step_text}>
                                            Pix ou cartão. Retire na loja ou
                                            receba no endereço informado.
                                        </span>
                                    </span>
                                </li>
                            </ol>
                        </div>
                    </div>

                    <div id='produtos' className={styles.product_roll}>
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
