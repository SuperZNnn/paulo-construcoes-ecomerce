<div align="center">

<img src="public/images/paulo_logo.png" alt="Paulo Construções" height="90" />

# Paulo Construções — Loja online

**E-commerce de materiais de construção em produção**, integrado em tempo real
ao sistema de estoque da loja física, com pagamento por Pix e cartão.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma)](https://www.prisma.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Vercel](https://img.shields.io/badge/deploy-Vercel-000000?logo=vercel)](https://vercel.com)

🌐 **[pauloconstrucoes.com.br](https://pauloconstrucoes.com.br)**

</div>

---

## Sobre o projeto

A **Paulo Construções** é uma loja de materiais de construção em Timbaúba (PE).
Este repositório é a **loja virtual** que desenvolvi para ela: o cliente busca
produtos (inclusive lendo o código de barras com a câmera do celular), monta o
carrinho, envia o pedido, a loja confirma estoque e frete, e o cliente paga
por **Pix ou cartão** pela [Pagar.me](https://pagar.me).

O sistema tem duas partes que dividem o mesmo banco de dados:

| Projeto | Para quem | Repositório |
| --- | --- | --- |
| **Loja** (este) | Clientes | — |
| **Painel administrativo** | Funcionários: aprovar, alterar e cancelar pedidos; imagens; vitrines; permissões | privado |

O catálogo **não é cadastrado à mão**: preços, estoque, grupo e unidade de
venda vêm da API do sistema de gestão que a loja física já usa. A loja online
só cuida de vitrine, imagens, pedidos e pagamentos.

## Telas

<table>
  <tr>
    <td colspan="2"><img src="docs/screenshots/home.png" alt="Página inicial com a vitrine Ofertas da semana" /></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/produto.png" alt="Página de produto vendido por quilo, com preço no Pix e no cartão" /><br /><sub><b>Produto</b>: preço no Pix e no cartão, venda por quilo, estoque em tempo real</sub></td>
    <td width="50%"><img src="docs/screenshots/busca.png" alt="Resultado da busca por prego" /><br /><sub><b>Busca</b>: tolerante a abreviações e ordenada pelas palavras digitadas</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/carrinho.png" alt="Carrinho de visitante com contador de expiração" /><br /><sub><b>Carrinho</b>: visitante com expiração em 15 min, quantidade em kg ou unidade</sub></td>
    <td width="50%"><img src="docs/screenshots/checkout.png" alt="Checkout com escolha de retirada ou entrega" /><br /><sub><b>Checkout</b>: retirada ou entrega; o pagamento só vem depois da loja confirmar</sub></td>
  </tr>
</table>

<p align="center"><b>No celular</b></p>

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/mobile-home.png" alt="Página inicial no celular" /></td>
    <td width="25%"><img src="docs/screenshots/mobile-produto.png" alt="Produto no celular" /></td>
    <td width="25%"><img src="docs/screenshots/mobile-codigo-de-barras.png" alt="Busca por código de barras com a câmera" /></td>
    <td width="25%"><img src="docs/screenshots/mobile-carrinho.png" alt="Carrinho no celular" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Início</sub></td>
    <td align="center"><sub>Produto</sub></td>
    <td align="center"><sub>Leitor de código de barras</sub></td>
    <td align="center"><sub>Carrinho</sub></td>
  </tr>
</table>

## Sumário

- [Telas](#telas)
- [Destaques técnicos](#destaques-técnicos)
- [Funcionalidades](#funcionalidades)
- [Stack](#stack)
- [Arquitetura](#arquitetura)
- [Fluxo de um pedido](#fluxo-de-um-pedido)
- [Segurança](#segurança)
- [Performance e SEO](#performance-e-seo)
- [Como rodar localmente](#como-rodar-localmente)
- [Estrutura de pastas](#estrutura-de-pastas)
- [Documentação detalhada](#documentação-detalhada)
- [Autor](#autor)
- [Licença](#licença)

## Destaques técnicos

Problemas reais que precisei resolver neste projeto:

- **Integração com um sistema legado de estoque.** Os produtos vêm de uma API
  externa com token que expira. O token é renovado de forma transparente num
  `401`, **uma única vez** mesmo com várias consultas simultâneas, e cada
  consulta existe em duas versões: com cache de 60 s para exibir e sem cache
  para criar pedido e cobrar ([`lib/lojabd.ts`](src/lib/lojabd.ts)).
- **Pagamentos sem confiar no navegador nem no webhook.**
  - O cartão é tokenizado no navegador: número e CVV **nunca** chegam ao
    servidor (PCI-DSS).
  - Preços, frete e parcelas são **sempre recalculados no servidor**.
  - O corpo do webhook é tratado só como gatilho: o servidor consulta a
    Pagar.me para saber o status real. Um webhook forjado não tem efeito.
  - Processamento idempotente: evento repetido não duplica e-mails nem altera
    pedidos.
  - Trava contra cobrança dupla (`pagarmeid = 'PROCESSING'` antes de cobrar).
- **Estorno seguro.** O pedido só vira `canceled` **depois** de a Pagar.me
  aceitar o estorno. Pagamento reprovado pelo antifraude é estornado
  automaticamente sem cancelar o pedido, para o cliente tentar de novo.
- **Venda fracionada.** Produtos vendidos por quilo ou metro aceitam quantidade
  quebrada (até 3 casas), com o total calculado em centavos uma única vez para
  evitar erro de arredondamento. Como a Pagar.me só aceita quantidade inteira,
  o item vai como `1 × valor da linha` com a quantidade na descrição.
- **Leitor de código de barras no navegador.** Usa o `BarcodeDetector` nativo
  (Chrome/Android) e cai para a biblioteca [ZXing](https://github.com/zxing-js/library)
  no iPhone e em navegadores sem suporte. Permite trocar de câmera e aceita
  tanto o código de barras quanto o QR Code com o link do produto.
- **Busca tolerante** ao jeito como o cliente digita: sem acento, com
  abreviações do sistema da loja (`mangueira` → `mang`), com as 4 primeiras
  letras de cada palavra, e ordenada pela **ordem das palavras digitadas**
  ([`search/rank.ts`](src/app/%28client%29/search/rank.ts)).
- **Recomendações sem serviço externo.** "Talvez você goste" pondera os grupos
  dos produtos vistos recentemente e o grupo do produto atual, e embaralha com
  semente fixa para o resultado ser estável entre visitas
  ([`lib/recommendations.ts`](src/lib/recommendations.ts)).
- **Páginas estáticas com usuário logado.** As páginas públicas são ISR (servidas
  pela CDN). Para o Header saber se o cliente está logado sem tornar a página
  dinâmica, existe um cookie não sensível `logged_in` lido no navegador, ao
  lado do cookie de sessão `httpOnly`.

## Funcionalidades

### Para o cliente

- **Catálogo** com preço à vista (Pix) e no cartão, estoque e unidade de venda
  (`UN`, `KG`, `MT`).
- **Busca por texto** e **busca por código de barras / QR Code** (digitando ou
  pela câmera).
- **Página inicial** com carrosséis: Ofertas da semana, Você viu recentemente,
  Mais vendidos e listas por grupo (montadas no painel admin).
- **Página do produto** com link para o grupo, "Talvez você goste",
  compartilhamento e imagem de prévia própria para WhatsApp e redes sociais.
- **Carrinho** para visitante (cookie assinado, 15 min, com contador) ou salvo
  na conta.
- **Pedido em etapas**: entrega em casa ou retirada na loja → a loja confirma
  estoque e frete → o cliente paga → a página do pedido se atualiza sozinha.
- **Pedido alterado pela loja**: se faltar estoque, a loja remove ou reduz
  itens e o cliente vê o que mudou (riscado) e o novo total antes de pagar.
- **Pagamento** por Pix (QR Code válido por 1 h) ou cartão de crédito/débito
  (até 10x, conforme o valor).
- **Cancelamento** pelo próprio cliente, com estorno automático se já pagou.
- **Conta**: cadastro com confirmação por e-mail, login com senha (2FA opcional)
  ou com Google, recuperação de senha.
- **E-mails transacionais**: confirmação de cadastro, recuperação de senha,
  pedido recebido e mudanças de status do pedido.

### Para a loja

- Aviso por **e-mail** e **notificação push** (Web Push) a cada pedido novo ou
  pago.
- **Abrir/fechar a loja** pelo painel: com a loja fechada, não entram nem são
  pagos pedidos.
- Imagens por produto, por grupo ou por **regra de padrão no nome** (ex.: toda
  "LUVA" usa a mesma foto), para não precisar fotografar milhares de itens.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Framework | **Next.js 16** (App Router, Server Actions, ISR, Turbopack) + **React 19** com React Compiler |
| Linguagem | **TypeScript** (modo `strict`) |
| Banco | **PostgreSQL** + **Prisma 7** (`@prisma/adapter-pg`) |
| Produtos e estoque | API REST do sistema de gestão da loja |
| Pagamentos | **Pagar.me** Core API v5 (Pix, crédito, débito) + webhook |
| Autenticação | JWT em cookie `httpOnly`, `bcrypt`, 2FA (TOTP com `otplib`), **Firebase Auth** (Google) |
| Formulários | `react-hook-form` + `yup` |
| Imagens | **Amazon S3** com URLs assinadas |
| E-mail | Nodemailer (SMTP) |
| Notificações | Web Push (VAPID) + Service Worker |
| Código de barras | `BarcodeDetector` nativo + ZXing |
| Estilo | CSS Modules |
| Hospedagem | **Vercel** |

## Arquitetura

```mermaid
flowchart LR
    C[Navegador do cliente] -->|páginas ISR / Server Actions| L[Loja - Next.js na Vercel]
    A[Painel admin - Next.js] --> DB[(PostgreSQL)]
    L --> DB
    L -->|produtos, preço, estoque| API[API do sistema da loja]
    A --> API
    C -->|tokeniza o cartão| PG
    L -->|cobranças| PG[Pagar.me]
    PG -->|webhook| L
    L --> S3[(Amazon S3 - imagens)]
    A --> S3
    L --> FB[Firebase Auth]
    L --> SMTP[E-mail SMTP]
    L -->|push| A
```

- **A API da loja é a fonte da verdade** de produtos, preços e estoque. O banco
  guarda o que é da loja online: pedidos, clientes, carrinho, imagens,
  vitrines e configurações.
- **Server Actions** fazem o papel de API: cada uma valida a entrada, tem
  rate limit por IP e usa módulos `server-only` para o que é sensível.
- Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## Fluxo de um pedido

```mermaid
stateDiagram-v2
    [*] --> pending: cliente envia o pedido
    pending --> pay_pending: loja confirma estoque e frete
    pending --> canceled: cliente/loja cancela
    pay_pending --> paid: webhook confirma o pagamento
    pay_pending --> canceled: cancelado / recusado pelo banco
    paid --> sent: saiu para entrega
    paid --> done: concluído
    sent --> done: concluído
    paid --> canceled: cancelado (com estorno)
```

1. O cliente envia o pedido **sem pagar**. O servidor recalcula preços e
   confere o estoque.
2. A loja revisa no painel (pode remover ou reduzir itens sem estoque) e
   **libera o pagamento**.
3. A página do pedido consulta só o status a cada 10 s (com a aba visível) e
   mostra o botão **Pagar** quando liberado.
4. O pagamento é confirmado pelo **webhook**, que dispara e-mails e push.

Tudo sobre Pix, cartão, antifraude, webhook e estorno:
[docs/PEDIDOS-E-PAGAMENTOS.md](docs/PEDIDOS-E-PAGAMENTOS.md).

## Segurança

| Ameaça | Proteção |
| --- | --- |
| Alterar preço pelo navegador | Preços, frete e parcelas recalculados no servidor a partir da API da loja |
| Webhook falso ("pedido pago") | Status confirmado consultando a própria Pagar.me |
| Cobrança dupla | Trava no pedido antes de cobrar + só pedidos `pay_pending` |
| Dados de cartão | Tokenização no navegador; o servidor só vê o `card_token` |
| Acesso a pedido de outra pessoa | Exige o token do pedido (enviado por e-mail) ou ser o dono logado |
| Força bruta | Rate limit por IP e por e-mail; 2FA opcional |
| Reuso de tokens | Todo JWT tem `typ` e `aud`: um token de carrinho não vale como sessão, e um token da loja não vale no admin |
| HTML injection em e-mails | Textos do usuário escapados |
| Open redirect | `?redirect=` só aceita caminhos internos |
| Clickjacking | `X-Frame-Options: DENY` e `frame-ancestors 'none'`, além de HSTS, `nosniff` e `Permissions-Policy` |

## Performance e SEO

- **ISR** (`revalidate = 60`) na página inicial, produto e grupo: servidas pela
  CDN e regeradas em segundo plano.
- Cache de 60 s nas consultas de exibição; consultas sem cache só onde o valor
  precisa estar exato (carrinho, pedido, pagamento).
- Imagens buscadas **em lote** e URLs assinadas estáveis durante o dia, para o
  cache do navegador funcionar.
- `sitemap.xml` e `robots.txt` gerados, metadados por página, **JSON-LD** de
  loja e de produto, e imagem Open Graph por produto.

## Como rodar localmente

> O projeto depende de serviços externos (API de estoque da loja, Pagar.me,
> Firebase, S3, SMTP). Sem as credenciais, as páginas que consultam produtos
> não carregam. O código fica aqui como referência.

Pré-requisitos: **Node.js 22+**, **Yarn** e um **PostgreSQL**.

```bash
# 1. Dependências
yarn install

# 2. Variáveis de ambiente
cp .env.example .env   # e preencha (veja docs/VARIAVEIS-DE-AMBIENTE.md)

# 3. Banco e cliente do Prisma
npx prisma db push
npx prisma generate

# 4. Servidor de desenvolvimento (http://localhost:3000)
yarn dev
```

| Comando | O que faz |
| --- | --- |
| `yarn dev` | Servidor de desenvolvimento |
| `yarn build` | `prisma generate` + build de produção |
| `yarn start` | Sobe o build de produção |
| `yarn format` | Prettier em `src/**/*.{ts,tsx,css}` |

> **Banco compartilhado com o admin:** `prisma/schema.prisma` é igual nos dois
> repositórios. Mudanças no schema são feitas nos dois e aplicadas uma vez com
> `prisma db push` ([detalhes](docs/DEPLOY.md#banco-de-dados)).

## Estrutura de pastas

```text
src/
├── actions/        Server Actions (validadas e com rate limit)
│   ├── auth.ts           Cadastro, login, 2FA, sessão
│   ├── commerce.ts       Carrinho, estoque, cancelamento
│   ├── pagarme.ts        Criar pedido, pagar com Pix e cartão
│   ├── orders.ts         Status do pedido (atualização automática)
│   ├── products.ts       Produtos, imagens, recomendações
│   └── ...
├── app/
│   ├── (client)/   Páginas da loja: produto, busca, grupo, carrinho, checkout, pedido, termos
│   ├── sso/        Login, cadastro e recuperação de senha
│   ├── token/      Links de confirmação enviados por e-mail
│   ├── webhooks/   Webhook da Pagar.me
│   ├── sitemap.ts, robots.ts
│   └── page.tsx    Página inicial
├── components/     Header, Menu, carrosséis, leitor de código, seletor de quantidade...
├── lib/            Código só de servidor: API da loja, tokens, S3, e-mail, estorno, rate limit
├── utils/          Funções puras: unidades, validações, segurança, formatação, e-mails
├── hooks/          Hook de toasts
└── generated/      Cliente do Prisma (gerado, fora do git)
prisma/schema.prisma  Modelo do banco (igual ao do admin)
docs/                 Documentação detalhada
```

## Documentação detalhada

| Documento | Conteúdo |
| --- | --- |
| [Arquitetura](docs/ARQUITETURA.md) | Como as partes se conectam, banco, cache, imagens, busca, recomendações, autenticação e segurança |
| [Pedidos e pagamentos](docs/PEDIDOS-E-PAGAMENTOS.md) | Status do pedido, alteração pela loja, Pix, cartão, antifraude, webhook, estorno e unidades |
| [Variáveis de ambiente](docs/VARIAVEIS-DE-AMBIENTE.md) | Todas as variáveis e para que servem |
| [Deploy](docs/DEPLOY.md) | Vercel, banco, Pagar.me, Firebase e problemas conhecidos |

## Autor

Desenvolvido por **[SuperZNnn](https://github.com/SuperZNnn)** para a Paulo
Construções.

## Licença

© 2026 SuperZNnn. **Todos os direitos reservados.** O código está público
apenas para consulta, como portfólio: não é permitido copiar, modificar,
distribuir ou usar sem autorização. Veja [LICENSE](LICENSE).
