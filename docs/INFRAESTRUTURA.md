# Infraestrutura

Onde a loja roda, de quais serviços ela depende e problemas encontrados em
produção.

- [Hospedagem](#hospedagem)
- [Serviços externos](#serviços-externos)
- [Segredos e configuração](#segredos-e-configuração)
- [Banco compartilhado com o admin](#banco-compartilhado-com-o-admin)
- [Webhook da Pagar.me](#webhook-da-pagarme)
- [Problemas resolvidos em produção](#problemas-resolvidos-em-produção)

## Hospedagem

| Item | Como é |
| --- | --- |
| Plataforma | **Vercel**, com deploy automático a cada push na branch de produção |
| Runtime | Node.js 22+ (`"engines": { "node": ">=22" }`) |
| Build | `prisma generate && next build` |
| Domínio | `pauloconstrucoes.com.br` (com e sem `www`) |
| Entrega | Páginas públicas em **ISR**, servidas pela CDN da Vercel e regeradas em segundo plano. As partes dinâmicas (carrinho, checkout, pedido, pagamento) rodam como Server Actions |

## Serviços externos

| Serviço | Para que a loja usa | Onde roda |
| --- | --- | --- |
| **PostgreSQL** | Pedidos, clientes, carrinho, imagens, vitrines, configurações (o mesmo banco do admin) | Servidor |
| **API do sistema da loja** | Produtos, preços, estoque, grupo e unidade, em tempo real. Autenticação por token renovado automaticamente | Servidor |
| **Pagar.me** (Core API v5) | Cobranças Pix e cartão, consulta de status, estorno, webhook | Servidor (chave secreta) e navegador (só a chave pública, para tokenizar o cartão) |
| **Firebase Auth** | Login com Google. O navegador faz o login e o servidor confere o token com o Firebase Admin | Navegador e servidor |
| **Amazon S3** | Imagens dos produtos (`product/`, `group/`, `patterns/`), entregues por URL assinada | Servidor |
| **SMTP** | E-mails ao cliente (cadastro, senha, pedido) e avisos à loja | Servidor |
| **Web Push (VAPID)** | Notificação no celular/computador dos administradores a cada pedido novo ou pago | Servidor e Service Worker |
| **ViaCEP** | Preenche o endereço de cobrança do cartão a partir do CEP | Navegador |

## Segredos e configuração

Toda a configuração vem de variáveis de ambiente da Vercel. Nada sensível fica
no repositório.

- **Separação servidor × navegador:** só vão para o navegador (prefixo
  `NEXT_PUBLIC_`) valores feitos para serem públicos: a chave pública da
  Pagar.me, a configuração do Firebase no cliente, a chave pública VAPID e as
  URLs do site. Chave secreta da Pagar.me, credenciais da AWS, conta de
  serviço do Firebase, senha do SMTP e segredo do JWT ficam só no servidor, em
  módulos marcados com `server-only`, o que faz o build falhar se algum deles
  for importado por código do navegador.
- **Credenciais da API da loja:** o token de acesso fica guardado no banco
  (compartilhado entre as instâncias) e em cache na memória. Quando expira, é
  renovado com as credenciais de cliente, uma vez só mesmo com várias
  consultas simultâneas.
- **Chave privada do Firebase:** o código aceita a chave com ou sem aspas e com
  `\n` escrito ou quebras de linha reais, porque o painel da Vercel guarda o
  valor exatamente como foi colado.
- **JWT:** todos os tokens levam `typ` e `aud`, então mesmo que loja e admin
  compartilhem infraestrutura, um token emitido por um não é aceito pelo outro.

## Banco compartilhado com o admin

Loja e admin leem e escrevem no mesmo PostgreSQL, com o mesmo
`prisma/schema.prisma` copiado nos dois repositórios.

- O schema é sincronizado com `prisma db push` (sem pasta de migrations).
- A mudança no banco é aplicada **antes** do deploy do código que usa a coluna
  nova. Na ordem inversa, o Prisma tentaria ler uma coluna inexistente e as
  páginas quebrariam.
- Mudanças que apagam dados são revisadas no aviso do `db push` antes de
  serem confirmadas.

## Webhook da Pagar.me

- Endpoint: `POST /webhooks/pagarme`.
- Eventos assinados: `order.paid`, `charge.paid`, `order.payment_failed`,
  `charge.payment_failed`, `order.refunded` e `charge.refunded`.
- **Basic Auth** é uma camada extra opcional. A garantia real é que o servidor
  consulta a Pagar.me antes de mudar qualquer pedido (ver
  [Pedidos e pagamentos](PEDIDOS-E-PAGAMENTOS.md#webhook-da-pagarme)).
- Se a Pagar.me não responde na consulta, o webhook devolve **503** para ela
  reenviar depois. O processamento é idempotente, então reenvios não duplicam
  e-mails nem mudam pedidos já processados.
- A tokenização do cartão no navegador só funciona no domínio cadastrado no
  painel da Pagar.me.

## Problemas resolvidos em produção

| Sintoma | Causa | Solução |
| --- | --- | --- |
| Login com Google falhando só na Vercel com `ERR_REQUIRE_ESM … jose` | O `firebase-admin` 14 depende de `jwks-rsa` 4 → `jose` 6, que só existe como ESM e não é carregado pela função da Vercel | `firebase-admin` fixado na versão 13. Erros do login com Google são registrados com a causa exata (variável ou configuração errada) |
| Página quebrada logo depois de um deploy | Código novo lendo uma coluna que ainda não existia no banco compartilhado | Ordem fixa: `db push` antes do deploy |
| Cartão "recusado" com "Transação aprovada" no log | O banco aprovou, mas o **antifraude** da Pagar.me reprovou depois | O webhook distingue os dois casos: no antifraude, estorna a autorização e mantém o pedido aberto para nova tentativa |
| "React error #441" em produção | Uma Server Action lançou exceção, e em produção o React esconde a mensagem | As Server Actions não lançam exceção: devolvem `{ success, status }` e a tela mostra a mensagem. O motivo técnico fica no log da Vercel |
| Webhook respondendo 401 | Cabeçalho Basic Auth com credenciais diferentes das configuradas | A Basic Auth só recusa quando o cabeçalho vem **errado**. A ausência é aceita, porque a segurança vem da consulta à Pagar.me |
