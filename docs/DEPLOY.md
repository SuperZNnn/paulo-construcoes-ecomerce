# Deploy

A loja roda na **Vercel**. Cada push na branch de produção gera um deploy, e o
comando de build é `yarn build` (`prisma generate && next build`).

- [Checklist](#checklist)
- [Banco de dados](#banco-de-dados)
- [Vercel](#vercel)
- [Pagar.me](#pagarme)
- [Firebase (login com Google)](#firebase-login-com-google)
- [Problemas conhecidos](#problemas-conhecidos)

## Checklist

1. Mudou o `prisma/schema.prisma`? Rode `npx prisma db push` **antes** do deploy
   ([veja abaixo](#banco-de-dados)).
2. Variáveis novas cadastradas na Vercel ([lista](VARIAVEIS-DE-AMBIENTE.md)).
3. `yarn build` passando localmente.
4. Depois do deploy, teste: página inicial, produto, carrinho, checkout e
   página do pedido.

## Banco de dados

O banco é **compartilhado com o admin**. O schema é uma cópia igual nos dois
repositórios.

```bash
# Aplica no banco as mudanças do schema (rodar UMA vez, de qualquer um dos projetos)
npx prisma db push

# Gera o cliente do Prisma (o build já faz)
npx prisma generate
```

- Rode o `db push` **antes** de publicar código que lê uma coluna nova. Senão o
  Prisma tenta ler uma coluna que não existe e a página quebra.
- Confira o que o `db push` mostra antes de confirmar. Se ele avisar de **perda
  de dados**, pare e revise a mudança.
- Não há pasta de migrations: o banco é sincronizado com `db push`.

## Vercel

- **Node.js 22+** (o `package.json` tem `"engines": { "node": ">=22" }`).
- **Domínios:** `pauloconstrucoes.com.br` e `www.pauloconstrucoes.com.br`.
- **Variáveis:** cadastre no ambiente **Production** (e em Preview, se usar).
  Não coloque aspas em volta dos valores.
- Depois de mudar uma variável, faça um **redeploy** para ela valer.

## Pagar.me

1. Use as chaves de **produção** (`sk_…` e `pk_…`) nas variáveis de produção. O
   painel admin precisa da **mesma** `PAGARME_SECRET_KEY` para estornar.
2. Cadastre o domínio da loja no painel da Pagar.me (exigido para tokenizar o
   cartão no navegador).
3. **Webhook:** URL `https://pauloconstrucoes.com.br/webhooks/pagarme`, com os
   eventos `order.paid`, `charge.paid`, `order.payment_failed`,
   `charge.payment_failed`, `order.refunded` e `charge.refunded`.
4. Basic Auth no webhook é opcional. Se ativar, use as mesmas credenciais de
   `PAGARME_WEBHOOK_USER` / `PAGARME_WEBHOOK_PASS`.
5. Webhooks que falharam podem ser reenviados pelo painel da Pagar.me. O
   processamento é idempotente: um evento repetido não duplica e-mails nem
   pedidos.

## Firebase (login com Google)

1. Em **Authentication → Settings → Authorized domains**, adicione os domínios
   da loja.
2. Gere uma **conta de serviço** (Project settings → Service accounts) e use o
   `client_email` e a `private_key` nas variáveis `FIREBASE_CLIENT_EMAIL` e
   `FIREBASE_PRIVATE_KEY`.
3. Se o login falhar, procure no log da Vercel a linha `❌ Login com Google:`.
   Ela diz qual variável ou configuração está errada.

## Problemas conhecidos

| Sintoma | Causa / solução |
| --- | --- |
| Login com Google: `ERR_REQUIRE_ESM … jose` | O `firebase-admin` 14 usa `jwks-rsa` 4 → `jose` 6 (só ESM), que a Vercel não carrega. **Mantenha o `firebase-admin` na versão 13.** |
| "React error #441" em produção | Uma Server Action lançou exceção. O motivo real está no log da Vercel |
| Página quebra depois de um deploy | Coluna nova no schema sem `prisma db push` |
| Cartão recusado com "Transação aprovada" no log | Reprovado pelo **antifraude** depois de o banco aprovar. O estorno é automático |
| Webhook com 401 | O cabeçalho veio com credenciais diferentes de `PAGARME_WEBHOOK_USER`/`PASS` |
