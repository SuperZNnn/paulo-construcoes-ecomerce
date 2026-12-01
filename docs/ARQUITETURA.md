# Arquitetura

- [Visão geral](#visão-geral)
- [Banco compartilhado](#banco-compartilhado)
- [Produtos: API da loja](#produtos-api-da-loja)
- [Cache e invocações](#cache-e-invocações)
- [Imagens dos produtos](#imagens-dos-produtos)
- [Busca](#busca)
- [Recomendações ("Talvez você goste")](#recomendações-talvez-você-goste)
- [Autenticação e sessão](#autenticação-e-sessão)
- [Segurança](#segurança)

## Visão geral

```mermaid
flowchart LR
    C[Navegador do cliente] -->|páginas ISR / Server Actions| L[Loja - Next.js na Vercel]
    A[Painel admin - Next.js] --> DB[(PostgreSQL)]
    L --> DB
    L -->|produtos, preço, estoque| API[API do sistema da loja]
    A --> API
    L -->|pagamentos| PG[Pagar.me]
    PG -->|webhook| L
    L --> S3[(Amazon S3 - imagens)]
    A --> S3
    L --> FB[Firebase Auth]
    L --> SMTP[E-mail SMTP]
```

| Peça | Papel |
| --- | --- |
| **Loja** (este repositório) | Vitrine, carrinho, checkout, pagamento, conta do cliente, webhook da Pagar.me |
| **Painel admin** (repositório privado) | Aprovar/enviar/cancelar pedidos, imagens, vitrines da página inicial, funcionários |
| **PostgreSQL** | Pedidos, usuários, carrinho, configurações, imagens, logs |
| **API da loja** | Fonte da verdade de produtos, preços, estoque, grupo e unidade |

## Banco compartilhado

Loja e admin usam **o mesmo banco** e o mesmo `prisma/schema.prisma` (copiado
nos dois repositórios). O banco não usa migrations: o schema é sincronizado
com `prisma db push`, e a mudança no banco entra **antes** do código que lê a
coluna nova, para nenhuma das duas aplicações consultar uma coluna que ainda
não existe. Arquivos com regra de negócio comum aos dois lados (estorno,
itens do pedido) também são cópias idênticas.

Principais modelos:

| Modelo | Conteúdo |
| --- | --- |
| `Order` | Pedido: itens (JSON), totais Pix/cartão, frete, status, `pagarmeid`, `paymentMethod`, `cancelKey` |
| `User`, `WaitingUser` | Clientes e cadastros aguardando confirmação |
| `ClientCart` | Carrinho de quem está logado (visitante usa cookie assinado) |
| `TokenManager` | Tokens de confirmação de e-mail / recuperação de senha |
| `Config` | Loja aberta/fechada, mostrar "Mais vendidos", token da API, inscrições de push dos admins |
| `ProductImage`, `ProductGroupImage`, `ProductImageRule` | Imagens por produto, por grupo e por padrão de nome |
| `BestSeller`, `HomeGroup` | Vitrines da página inicial (Ofertas da semana, listas por grupo) |
| `Funcionario`, `Permissao`, `FuncionarioPermissao`, `Logs` | Usados pelo admin |

## Produtos: API da loja

[`src/lib/lojabd.ts`](../src/lib/lojabd.ts) consulta `BD_URL/produtos-consulta`
por `descricao`, `codbarra` ou `grupo`.

- O token da API fica em memória. Num `401`, é renovado em `HOLDER_URL`, uma
  vez só mesmo com várias consultas simultâneas.
- Campos usados: `codbarra`, `descricao`, `valorminimo` (Pix), `valor`
  (cartão), `qtddisponivel`, `grupo`, `fabricante`, `unidade` (`UN`/`KG`/`MT`).
- Há duas versões de cada consulta:
  - **Sem cache** (`QueryBarCode`…) para conferir estoque, criar pedido e pagar.
  - **Com cache de 60 s** (`QueryBarCodeCached`…) para exibição.

## Cache e invocações

| Onde | Estratégia |
| --- | --- |
| Página inicial, produto, grupo | ISR, `revalidate = 60` (servidas da CDN, regeradas em segundo plano) |
| `sitemap.xml` | `revalidate = 3600` |
| Consultas de produto para exibição | `unstable_cache`, 60 s, tag `loja-produtos` (falhas não ficam em cache) |
| Regras e imagens de grupo | `unstable_cache`, 5 min, tag `product-images` |
| Header (logado ou não) | Lê o cookie não sensível `logged_in` no navegador, para as páginas poderem ser estáticas |
| Imagens do S3 | URL assinada estável durante o dia (o cache do navegador funciona) |

O estoque exibido pode atrasar até ~1 minuto, mas adicionar ao carrinho e
comprar sempre consultam o estoque atual.

## Imagens dos produtos

Ordem de prioridade (`getProductImageKeys`, sempre em lote):

1. **Imagem própria** do código de barras (`ProductImage`) → `product/…` no S3
2. **Imagem do grupo** (`ProductGroupImage`) → `group/…`
3. **Regra por padrão de nome** (`ProductImageRule`, com prioridade) → `patterns/…`
4. Imagem padrão (`/images/default_product.png`)

As imagens são cadastradas no admin. Para a prévia de links (WhatsApp, redes
sociais), `/produto/[codbarra]/og` devolve a imagem num endereço fixo da loja,
porque o link assinado do S3 expira.

## Busca

[`src/app/(client)/search/`](../src/app/%28client%29/search/):

1. Normaliza o texto (minúsculas, sem acento) e aplica abreviações (`plastico`
   → `plast`, `mangueira` → `mang`…).
2. Consulta a API com o termo inteiro, com as **4 primeiras letras de cada
   palavra** (`fio flexivel` → `fio flex`) e com a 1ª palavra.
3. Junta os resultados e ordena por **palavras na ordem digitada**: casar a 1ª
   palavra vale mais que a 2ª. Depois desempata por casamento exato >
   abreviação > pedaço da palavra.

### Busca por código de barras / QR Code

[`components/CodeSearch/`](../src/components/CodeSearch/index.tsx):

- Aceita o código digitado, o código de barras lido pela câmera ou um QR Code
  com o link do produto (`…/produto/<código>`).
- A opção de câmera aparece sempre no celular e, no computador, só se houver
  alguma câmera.
- Leitura: primeiro o `BarcodeDetector` nativo (Chrome no Android, mais rápido
  e sem baixar nada); no iPhone e em navegadores sem ele, a biblioteca ZXing,
  carregada só quando precisa.
- Depois da permissão, lista as câmeras do aparelho e deixa o cliente trocar
  (por padrão usa a traseira).

## Recomendações ("Talvez você goste")

[`src/lib/recommendations.ts`](../src/lib/recommendations.ts) monta 10 produtos:

- **Peso dos grupos:** cada produto visto recentemente soma `1/(1+posição)` ao
  grupo dele. O grupo do produto da página ganha `+2`. Ficam os 4 grupos de
  maior peso.
- **Vagas e ordem:** as vagas são divididas pelo peso, e os grupos aparecem
  intercalados.
- **Ordem dentro do grupo:** mais vendidos e com estoque primeiro. Os 3
  primeiros são fixos e o resto é embaralhado com semente no código do produto.
- **Ficam de fora:** o próprio produto, os sem estoque e os já vistos.

Os ajustes (`CURRENT_GROUP_BONUS`, `MAX_GROUPS`, `FIXED_TOP`) ficam no topo do
arquivo.

## Autenticação e sessão

| Fluxo | Como funciona |
| --- | --- |
| E-mail e senha | `bcrypt`, rate limit por e-mail e por IP, 2FA opcional (TOTP) |
| Google | Firebase Auth no navegador → `ValidateFirebaseToken` confere o token com o Firebase Admin. Só aceita e-mail verificado. Conta com 2FA precisa entrar com senha |
| Sessão | Cookie `session` (httpOnly, JWT de 4 h) + cookie `logged_in` (não sensível, só para o Header) |
| Visitante | Carrinho em cookie JWT `cart` (15 min) |

Todo JWT tem `typ` (sessão, 2fa, carrinho, cadastro, reset) e `aud`. Um token de
um fluxo não vale em outro, e um token da loja não vale no admin.

## Segurança

- **Server Actions são endpoints públicos:**
  - Os módulos sensíveis em `src/lib` são `server-only`.
  - As actions em `src/actions` validam tudo o que recebem e têm rate limit por
    IP ([`lib/ratelimit.ts`](../src/lib/ratelimit.ts), em memória, por instância).
- **Página do pedido:** exige o token do pedido (do e-mail) ou ser o dono logado.
- **Carrinho:** normalizado e com estoque conferido no servidor. Preços são
  sempre recalculados no servidor.
- **E-mails:** textos do usuário escapados (`escapeHtml`).
- **Redirecionamentos:** `?redirect=` só aceita caminhos internos.
- **Cartão:** nunca passa pelo servidor (tokenização no navegador).
- **Câmera:** liberada só para o próprio site (`Permissions-Policy: camera=(self)`).
