# Paulo Construções — Loja online (E-commerce)

Loja virtual da **Paulo Construções** (materiais de construção, Timbaúba - PE).
O cliente busca produtos, monta o carrinho, faz o pedido, a loja confirma
estoque e frete, e o pagamento é feito por **Pix ou cartão** via Pagar.me.

> O painel da loja (pedidos, produtos, imagens, funcionários) é outro projeto:
> [paulo-construcoes-admin](https://github.com/SuperZNnn/paulo-construcoes-admin).
> Os dois usam o **mesmo banco de dados**.

## Sumário

- [Stack](#stack)
- [Como rodar](#como-rodar)
- [Scripts](#scripts)
- [Estrutura de pastas](#estrutura-de-pastas)
- [Funcionalidades](#funcionalidades)
- [Documentação detalhada](#documentação-detalhada)

## Stack

| Camada | Tecnologia |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Turbopack, Server Actions) + React 19 |
| Banco | PostgreSQL com [Prisma 7](https://www.prisma.io) (`@prisma/adapter-pg`) |
| Produtos / estoque | API do sistema da loja (`BD_URL`), consultada em tempo real |
| Pagamentos | [Pagar.me Core API v5](https://docs.pagar.me) (Pix, crédito, débito) + webhook |
| Login social | Firebase Authentication (Google) + Firebase Admin |
| Imagens | Amazon S3 (URLs assinadas) |
| E-mail | Nodemailer (SMTP) |
| Notificações | Web Push (VAPID) |
| Leitura de código de barras | `BarcodeDetector` nativo com fallback para [ZXing](https://github.com/zxing-js/library) |
| Hospedagem | Vercel |

## Como rodar

Pré-requisitos: **Node.js 22+** e **Yarn**.

```bash
# 1. Dependências
yarn install

# 2. Variáveis de ambiente
#    Crie um arquivo .env na raiz (lista completa em docs/VARIAVEIS-DE-AMBIENTE.md)

# 3. Cliente do Prisma
npx prisma generate

# 4. Servidor de desenvolvimento (http://localhost:3000)
yarn dev
```

> **Banco compartilhado:** o schema (`prisma/schema.prisma`) é o mesmo nos dois
> projetos. Ao mudar o schema, altere **nos dois** e rode `npx prisma db push`
> **uma vez** (veja [Deploy](docs/DEPLOY.md#banco-de-dados)).

## Scripts

| Comando | O que faz |
| --- | --- |
| `yarn dev` | Servidor de desenvolvimento na porta 3000 |
| `yarn build` | `prisma generate` + build de produção |
| `yarn start` | Sobe o build de produção |
| `yarn format` | Prettier em `src/**/*.{ts,tsx,css}` |

## Estrutura de pastas

```text
src/
├── actions/        Server Actions chamadas pelo navegador (validadas e com rate limit)
├── app/
│   ├── (client)/   Páginas da loja: produto, busca, grupo, carrinho, checkout, pedido
│   ├── sso/        Login, cadastro e recuperação de senha
│   ├── token/      Links de confirmação enviados por e-mail
│   └── webhooks/   Webhook da Pagar.me
├── components/     Componentes de interface (Header, carrossel, cards, leitor de código...)
├── lib/            Código só de servidor (server-only): API da loja, tokens, S3, Pagar.me...
├── utils/          Funções puras (unidades, validações, segurança, formatação)
├── hooks/          Hooks React (toasts)
└── generated/      Cliente do Prisma (gerado, não editar)
prisma/schema.prisma  Modelo do banco (igual ao do admin)
```

## Funcionalidades

- **Catálogo vindo do sistema da loja**: preço à vista (Pix) e no cartão,
  estoque e unidade de venda (`UN`, `KG`, `MT`).
- **Busca por palavras** na ordem digitada, com abreviações e as 4 primeiras
  letras de cada palavra ([`search/rank.ts`](src/app/%28client%29/search/rank.ts)).
- **Busca por código de barras / QR Code**, digitando ou pela câmera do celular.
- **Página inicial** com carrosséis: Ofertas da semana, Você viu recentemente,
  Mais vendidos e listas por grupo (escolhidas no admin).
- **"Talvez você goste"** na página do produto, misturando o grupo do produto
  com os vistos recentemente ([`lib/recommendations.ts`](src/lib/recommendations.ts)).
- **Carrinho** com quantidade inteira (unidade) ou quebrada (kg/metro, até 3 casas).
- **Pedido em etapas**: o cliente envia o pedido → a loja confirma em até
  5 minutos → o cliente paga → a página do pedido se atualiza sozinha.
- **Pagamento** por Pix ou cartão (crédito/débito, tokenizado no navegador).
- **Conta de cliente** com e-mail e senha (2FA opcional) ou login com Google.
- **SEO**: ISR nas páginas públicas, `sitemap.xml`, `robots.txt`, JSON-LD de
  loja e produto, imagem de prévia por produto.

## Documentação detalhada

| Documento | Conteúdo |
| --- | --- |
| [Arquitetura](docs/ARQUITETURA.md) | Como as partes se conectam, cache, imagens, segurança |
| [Pedidos e pagamentos](docs/PEDIDOS-E-PAGAMENTOS.md) | Status do pedido, Pix, cartão, antifraude, webhook, estorno |
| [Variáveis de ambiente](docs/VARIAVEIS-DE-AMBIENTE.md) | Todas as variáveis e para que servem |
| [Deploy](docs/DEPLOY.md) | Vercel, banco, Firebase, webhook da Pagar.me |
