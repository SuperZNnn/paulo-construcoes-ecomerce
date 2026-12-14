import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './termos.module.css';

export const metadata: Metadata = {
    title: 'Termos de Serviço',
    alternates: { canonical: '/termos' },
    description:
        'Termos de Serviço e Condições de Uso do e-commerce da Paulo Construções.',
};

export default function TermsPage() {
    return (
        <article className={styles.terms}>
            <header>
                <h1>Termos de Serviço e Condições de Uso</h1>
                <p className={styles.updated}>
                    Última atualização: Outubro de 2026
                </p>
            </header>

            <p>
                Seja bem-vindo ao e-commerce da Paulo Construções
                (www.pauloconstrucoes.com.br). Ao acessar ou realizar compras
                em nosso site, você concorda com os seguintes Termos e
                Condições de Uso. Recomendamos a leitura atenta deste
                documento.
            </p>

            <section>
                <h2>1. Identificação do Estabelecimento</h2>
                <p>Este site é mantido e operado por:</p>
                <ul>
                    <li>
                        <b>Razão Social / Nome Fantasia:</b> Paulo Construções
                    </li>
                    <li>
                        <b>CNPJ:</b> 05.075.674/0001-79
                    </li>
                    <li>
                        <b>Endereço:</b> Praça Prof. José Mendes, nº 54 —
                        Timbaúba - PE
                    </li>
                    <li>
                        <b>Telefone / WhatsApp:</b> (81) 99258-8252
                    </li>
                    <li>
                        <b>Domínio Oficial:</b> www.pauloconstrucoes.com.br
                    </li>
                </ul>
            </section>

            <section>
                <h2>2. Produtos e Condições de Venda</h2>
                <ul>
                    <li>
                        <b>Catálogo:</b> Oferecemos produtos nas categorias de
                        materiais de construção, ferramentas e utensílios
                        domésticos.
                    </li>
                    <li>
                        <b>Área de Atendimento:</b> As vendas e entregas são
                        realizadas exclusivamente para o município de Timbaúba
                        - PE. Pedidos com endereço fora desta região não serão
                        processados.
                    </li>
                    <li>
                        <b>Horário de Processamento de Vendas:</b> O
                        processamento das vendas e a separação de mercadorias
                        ocorrem estritamente durante o horário de funcionamento
                        da loja física:
                        <ul>
                            <li>
                                Segunda a Quinta-feira: 08:00 às 12:00 | 14:00
                                às 17:30
                            </li>
                            <li>
                                Sexta-feira: 08:00 às 12:00 | 13:30 às 15:30
                            </li>
                            <li>Domingo: 08:00 às 12:00</li>
                        </ul>
                    </li>
                </ul>
            </section>

            <section>
                <h2>3. Pagamentos e Verificação de Estoque</h2>
                <ul>
                    <li>
                        <b>Meios de Pagamento:</b> Aceitamos Cartão de Crédito,
                        Cartão de Débito e PIX.
                    </li>
                    <li>
                        <b>Processamento de Pagamentos:</b> As transações
                        online são processadas com segurança através da
                        plataforma terceirizada Pagar.me.
                    </li>
                    <li>
                        <b>Verificação de Estoque Físico:</b> Antes da
                        confirmação final e despacho da compra, a equipe da
                        loja verifica a disponibilidade física dos itens em
                        estoque.
                    </li>
                    <li>
                        <b>Cancelamento Pré-Envio:</b> O cliente pode solicitar
                        o cancelamento da compra a qualquer momento antes do
                        envio do pedido, mesmo que o pagamento já tenha sido
                        confirmado.
                    </li>
                </ul>
            </section>

            <section>
                <h2>4. Frete, Entregas e Prazos</h2>
                <ul>
                    <li>
                        <b>Método de Entrega:</b> A entrega é efetuada por meio
                        de transporte e frota próprios da loja.
                    </li>
                    <li>
                        <b>Transparência de Valores:</b> O valor do frete e a
                        estimativa de entrega são exibidos na tela do pedido
                        antes da confirmação e finalização do pagamento. Todos
                        os valores referentes a produtos e taxas são informados
                        de maneira clara no checkout.
                    </li>
                </ul>
            </section>

            <section>
                <h2>5. Trocas, Devoluções e Cancelamentos</h2>

                <h3>5.1. Cancelamento Antes do Envio</h3>
                <p>
                    Caso o cancelamento ocorra diretamente pelo e-commerce
                    antes do despacho da mercadoria, o estorno é processado
                    automaticamente pelo próprio sistema.
                </p>

                <h3>5.2. Desistência, Trocas e Devoluções Pós-Recebimento</h3>
                <p>
                    Para efetuar trocas, devoluções ou exercer o direito de
                    arrependimento referente a compras efetuadas online:
                </p>
                <ul>
                    <li>
                        <b>Procedimento Presencial:</b> O cliente deve
                        comparecer à nossa loja física (Praça Prof. José
                        Mendes, nº 54, Timbaúba - PE).
                    </li>
                    <li>
                        <b>Documentação Necessária:</b> É obrigatória a
                        apresentação de um documento oficial de identificação
                        com foto (CPF) referente à compra e do comprovante
                        online de compra.
                    </li>
                    <li>
                        <b>Forma de Estorno/Reembolso:</b> O estorno será
                        efetuado na mesma modalidade de pagamento utilizada na
                        compra original:
                        <ul>
                            <li>
                                Compras no Cartão de Crédito/Débito: O estorno
                                será solicitado à operadora de cartão.
                            </li>
                            <li>
                                Compras via PIX: O valor será devolvido via
                                transferência PIX para a conta do titular da
                                compra.
                            </li>
                        </ul>
                    </li>
                </ul>
            </section>

            <section>
                <h2>6. Cadastro, Contas de Usuário e Segurança</h2>
                <ul>
                    <li>
                        <b>Compra sem Cadastro:</b> Não é obrigatório criar uma
                        conta para realizar compras no site.
                    </li>
                    <li>
                        <b>Benefícios do Cadastro:</b> A criação de conta
                        oferece a comodidade de preenchimento automático
                        (autocomplete) dos dados de identificação do cliente
                        (Nome Completo, CPF e E-mail). Dados de cartão de
                        crédito não são salvos.
                    </li>
                    <li>
                        <b>Responsabilidade com Credenciais:</b> O cliente é
                        inteiramente responsável por manter o sigilo de sua
                        senha de acesso. Caso perca o acesso, o site
                        disponibiliza uma rota oficial de recuperação de senha.
                    </li>
                    <li>
                        <b>Uso Indevido ou Fraude:</b> Apresentação de
                        documentos falsificados, dados fraudulentos ou
                        tentativa de mau uso da plataforma resultará no
                        imediato encerramento e exclusão da conta de usuário
                        pela loja.
                    </li>
                </ul>
            </section>

            <section>
                <h2>7. Propriedade Intelectual e Créditos</h2>
                <p>
                    Todo o conteúdo do site (textos, logotipos, layout, marcas
                    e banco de dados) é de propriedade exclusiva da Paulo
                    Construções ou licenciado por terceiros.
                </p>
                <p>
                    Os ícones utilizados na interface do site foram obtidos com
                    licença de atribuição da plataforma{' '}
                    <a
                        href='https://www.flaticon.com/'
                        target='_blank'
                        rel='noopener noreferrer'
                    >
                        Flaticon
                    </a>{' '}
                    (autores: Surang, Uniconlabs, Iconbox e Freepik).
                </p>
            </section>

            <section>
                <h2>8. Proteção de Dados (LGPD)</h2>
                <p>
                    A loja coleta apenas os dados estritamente necessários para
                    o processamento de pedidos, emissão de comprovantes e
                    logística de entrega (Nome, CPF, E-mail, Telefone e
                    Endereço).
                </p>
                <p>
                    Nenhum dado pessoal é vendido ou compartilhado com
                    terceiros, exceto os estritamente necessários para o
                    processamento do pagamento (Pagar.me) e cumprimento de
                    obrigações legais.
                </p>
            </section>

            <section>
                <h2>9. Foro e Legislação Aplicável</h2>
                <p>
                    Estes Termos de Serviço são regidos pelas leis da República
                    Federativa do Brasil, em especial pelo Código de Defesa do
                    Consumidor (Lei nº 8.078/1990) e pela Lei Geral de Proteção
                    de Dados (Lei nº 13.709/2018).
                </p>
                <p>
                    Para a resolução de eventuais litígios decorrentes deste
                    termo, fica eleito o Foro da Comarca de Timbaúba - PE, com
                    renúncia expressa a qualquer outro, por mais privilegiado
                    que seja.
                </p>
            </section>

            <p className={styles.back}>
                <Link prefetch={false} href='/'>← Voltar para a loja</Link>
            </p>
        </article>
    );
}
