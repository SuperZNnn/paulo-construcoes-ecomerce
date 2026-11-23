# Variáveis de ambiente

Crie um arquivo `.env` na raiz do projeto em desenvolvimento e cadastre as
mesmas variáveis na Vercel (**Settings → Environment Variables**) em produção.

> **Nunca** faça commit do `.env`. Variáveis com `NEXT_PUBLIC_` vão para o
> navegador: só coloque nelas o que pode ser público.
>
> Na Vercel o valor fica **exatamente** como foi colado. Não coloque aspas em
> volta. Na `FIREBASE_PRIVATE_KEY`, o código aceita a chave com ou sem aspas e
> com `\n` escrito ou quebras de linha reais.

## Banco e site

| Variável | Obrigatória | Para que serve |
| --- | --- | --- |
| `DATABASE_URL` | sim | PostgreSQL (o mesmo banco do admin) |
| `JWT_SECRET` | sim | Assina sessão, carrinho e tokens de e-mail. Recomendado: diferente do admin |
| `NEXT_PUBLIC_APP_URL` | sim | URL pública da loja (links de e-mail, compartilhamento, SEO) |
| `NEXT_PUBLIC_ADMIN_URL` | sim | URL do painel admin (QR Code do pedido para a loja) |
| `GOOGLE_SITE_VERIFICATION` | não | Código do Google Search Console (meta tag de verificação) |

## API do sistema da loja (produtos e estoque)

| Variável | Para que serve |
| --- | --- |
| `BD_URL` | Base da API de produtos (`/produtos-consulta`) |
| `HOLDER_URL` | Base da API de autenticação (`/api/auth/token`) para renovar o token |
| `BD_SECRET` | Chave do registro em `Config` que guarda o token da API |
| `PAULOBD_CLIENT_ID` | Credencial para gerar o token da API |
| `PAULOBD_CLIENT_SECRET` | Credencial para gerar o token da API |
| `PAULOBD_CLIENT_APP_ID` | Credencial para gerar o token da API |

## Pagar.me

| Variável | Para que serve |
| --- | --- |
| `PAGARME_SECRET_KEY` | Chave secreta (`sk_…`): criar cobranças, consultar e estornar. **Em produção, a chave de produção** |
| `NEXT_PUBLIC_PAGARME_PUBLIC_KEY` | Chave pública (`pk_…`): tokenizar o cartão no navegador |
| `PAGARME_WEBHOOK_USER` | Usuário do Basic Auth do webhook (camada extra, opcional) |
| `PAGARME_WEBHOOK_PASS` | Senha do Basic Auth do webhook |

## Login com Google (Firebase)

| Variável | Para que serve |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_AUTH_API_KEY` | Configuração do Firebase no navegador |
| `NEXT_PUBLIC_FIREBASE_AUTH_AUTH_DOMAIN` | Configuração do Firebase no navegador |
| `NEXT_PUBLIC_FIREBASE_AUTH_PROJECT_ID` | Projeto do Firebase (navegador e servidor) |
| `NEXT_PUBLIC_FIREBASE_AUTH_STORAGE_BUCKET` | Configuração do Firebase no navegador |
| `NEXT_PUBLIC_FIREBASE_AUTH_MESSAGING_SENDER_ID` | Configuração do Firebase no navegador |
| `NEXT_PUBLIC_FIREBASE_AUTH_APP_ID` | Configuração do Firebase no navegador |
| `NEXT_PUBLIC_FIREBASE_AUTH_MEASUREMENT_ID` | Configuração do Firebase no navegador |
| `FIREBASE_CLIENT_EMAIL` | Conta de serviço do Firebase Admin (servidor) |
| `FIREBASE_PRIVATE_KEY` | Chave privada da conta de serviço (`-----BEGIN PRIVATE KEY----- …`) |

## Imagens (Amazon S3)

| Variável | Para que serve |
| --- | --- |
| `AWS_REGION` | Região do bucket |
| `AWS_BUCKET_NAME` | Bucket das imagens (`product/`, `group/`, `patterns/`) |
| `AWS_ACCESS_KEY_ID` | Credencial com leitura no bucket |
| `AWS_SECRET_ACCESS_KEY` | Credencial com leitura no bucket |

## E-mail (SMTP)

| Variável | Para que serve |
| --- | --- |
| `SMTP_USER` / `SMTP_PASSWORD` | Conta da loja: e-mails enviados aos **clientes** |
| `SMTP_DEV_USER` / `SMTP_DEV_PASSWORD` | Conta usada para os avisos enviados **à loja** |
| `LOJA_EMAIL` | Endereço que recebe os avisos de pedido novo/pago |

## Notificações push (Web Push)

| Variável | Para que serve |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Chave pública VAPID (inscrição no navegador) |
| `VAPID_PRIVATE_KEY` | Chave privada VAPID (envio) |
| `VAPID_SUBJECT` | Contato do remetente (`mailto:…`) |

Gerar um par de chaves VAPID: `npx web-push generate-vapid-keys`.
