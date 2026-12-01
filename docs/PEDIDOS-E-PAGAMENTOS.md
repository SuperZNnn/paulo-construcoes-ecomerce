# Pedidos e pagamentos

Como um pedido nasce, é aprovado, pago, enviado ou cancelado, e como a loja
conversa com a **Pagar.me**.

- [Ciclo de vida do pedido](#ciclo-de-vida-do-pedido)
- [Alteração do pedido pela loja](#alteração-do-pedido-pela-loja)
- [Preços: Pix x cartão](#preços-pix-x-cartão)
- [Pix](#pix)
- [Cartão de crédito e débito](#cartão-de-crédito-e-débito)
- [Webhook da Pagar.me](#webhook-da-pagarme)
- [Cancelamento e estorno](#cancelamento-e-estorno)
- [Quantidades e unidades](#quantidades-e-unidades)
- [Arquivos principais](#arquivos-principais)

## Ciclo de vida do pedido

```mermaid
stateDiagram-v2
    [*] --> pending: cliente envia o pedido
    pending --> pay_pending: admin autoriza (Liberar compra)
    pending --> canceled: cliente/admin cancela
    pay_pending --> paid: webhook confirma o pagamento
    pay_pending --> canceled: cancelado / pagamento recusado pelo banco
    paid --> sent: admin marca "Saiu para entrega"
    paid --> done: admin marca "Concluído"
    sent --> done: admin marca "Concluído"
    paid --> canceled: cliente/admin cancela (com estorno)
    done --> [*]
    canceled --> [*]
```

| Status | Significado | Quem muda |
| --- | --- | --- |
| `pending` | Em análise: a loja confere estoque e frete | criado pelo cliente |
| `pay_pending` | Autorizado, aguardando o pagamento | admin |
| `paid` | Pagamento confirmado pela Pagar.me | webhook |
| `sent` | Saiu para entrega / pronto para retirada | admin |
| `done` | Concluído | admin |
| `canceled` | Cancelado (com estorno, se já tinha pago) | cliente, admin ou webhook |

O passo a passo para o cliente:

1. **Checkout** (`/finalizarpagamento`): escolhe *Receba em Casa* ou *Retire na
   Loja*, preenche os dados e clica em **Enviar pedido para a loja**. O
   servidor recalcula preços e estoque. O cliente **não** paga nesse momento.
2. **Página do pedido** (`/order/view?id=…&token=…`): mostra a linha do tempo e
   um contador de 5 minutos enquanto o pedido está em análise. O link com o
   `token` (a `cancelKey` do pedido) também vai por e-mail.
3. A página **se atualiza sozinha**: consulta só o status a cada 10 s, com a aba
   visível, por até 1 h. Quando o admin autoriza, aparece o botão **Pagar**.
4. O cliente paga com Pix ou cartão. O status muda para `paid` quando o
   **webhook** confirma.

> **Loja fechada:** com a loja fechada no admin (`LOJA_TOGGLE`), não é possível
> criar nem pagar pedidos, e os pedidos não pagos são cancelados.

## Alteração do pedido pela loja

Se faltar estoque, a loja pode **remover itens ou diminuir quantidades** no
painel admin antes de liberar o pagamento.

| Campo do `Order` | Conteúdo |
| --- | --- |
| `items` | Sempre os itens que **valem agora** (o que vai ser cobrado e entregue) |
| `itemsOriginal` | Itens como o cliente pediu. `null` = o pedido nunca foi alterado |
| `itemsAdjustedAt` | Quando a loja alterou os itens |

- [`utils/orderitems.ts`](../src/utils/orderitems.ts) (igual no admin) junta
  os dois: cada linha volta com `originalQuantity`, `removed` e `changed`, na
  ordem original do pedido.
- A página do pedido mostra o aviso **"Seu pedido foi alterado"**, a
  quantidade antiga riscada, a nova em destaque e o total atualizado. Itens
  removidos aparecem esmaecidos com "Removido por falta de estoque".
- A atualização automática da página (`GetOrderStatus`) devolve o status e o
  `itemsAdjustedAt`. Se a loja alterar o pedido com a página aberta, ela é
  recarregada com os itens novos.

## Preços: Pix x cartão

Cada produto tem dois preços vindos da API da loja:

| Campo da API | No código | Uso |
| --- | --- | --- |
| `valorminimo` | `prices.price` | **À vista / Pix** (menor preço) |
| `valor` | `prices.promo` | **Cartão** (crédito ou débito) |

O pedido guarda os dois totais (`totalAmount` e `totalAmountCard`). Quando o
pagamento é confirmado no cartão, o webhook troca `totalAmount` pelo total de
cartão, para o painel mostrar o valor que o cliente realmente pagou. O frete
fica separado, no campo `shipping`.

## Pix

- QR Code gerado na Pagar.me, válido por **1 hora** (`expires_in: 3600`).
- Gerar um Pix novo **cancela o Pix anterior** do mesmo pedido, para que só um
  QR Code fique pagável.

## Cartão de crédito e débito

- **PCI-DSS:** o número do cartão e o CVV **nunca** passam pelo servidor. O
  navegador gera um `card_token` direto na Pagar.me com a chave **pública**
  (`NEXT_PUBLIC_PAGARME_PUBLIC_KEY`), e só esse token vai para a Server Action.
- **Endereço de cobrança:** pedido no modal de pagamento, com preenchimento
  automático pelo CEP (ViaCEP). Vai **só para a Pagar.me** (antifraude), não é
  salvo no banco e não muda o endereço de entrega.
- **Parcelas** (calculadas no servidor sobre o total com frete):

  | Total | Máx. de parcelas |
  | --- | --- |
  | até R$ 49 | 1x |
  | até R$ 99 | 2x |
  | até R$ 199 | 3x |
  | até R$ 249 | 4x |
  | até R$ 299 | 5x |
  | até R$ 349 | 6x |
  | até R$ 399 | 7x |
  | até R$ 449 | 8x |
  | até R$ 499 | 9x |
  | acima | 10x |

- **Trava de pagamento:** antes de cobrar, o pedido é marcado com
  `pagarmeid = 'PROCESSING'`. Só um pagamento por vez passa, e só em pedido
  `pay_pending`. Isso evita cobrar duas vezes o mesmo pedido.
- **Chave do pedido:** gerar o Pix ou cobrar o cartão exige o id **e** a
  `cancelKey` do pedido. Só com o id, ninguém consegue gerar um Pix novo (o
  que cancelaria o QR Code do cliente).
- **Reprovado pelo antifraude:** o pedido **não** é cancelado. A cobrança é
  cancelada/estornada (o banco pode ter autorizado o valor) e o cliente pode
  tentar com outro cartão ou com Pix.

## Webhook da Pagar.me

Rota: `POST /webhooks/pagarme` ([`route.ts`](../src/app/webhooks/pagarme/route.ts)).

```mermaid
sequenceDiagram
    participant P as Pagar.me
    participant W as /webhooks/pagarme
    participant DB as Banco
    P->>W: evento (order.paid, charge.paid...)
    W->>P: GET /orders/{id} ou /charges/{id} (chave secreta)
    P-->>W: status real da cobrança + código do pedido
    W->>DB: atualiza o pedido (paid / canceled...)
    W-->>P: 200 (ou 503 para a Pagar.me reenviar)
```

- **O corpo do webhook não é confiável.** Ele serve só como gatilho: o servidor
  consulta a própria Pagar.me e usa apenas o que ela devolve. Um webhook
  forjado ("pedido pago") não tem efeito.
- **Basic Auth** (`PAGARME_WEBHOOK_USER` / `PAGARME_WEBHOOK_PASS`) é uma camada
  extra: cabeçalho presente com credenciais **erradas** → 401. A Pagar.me em
  produção pode não enviar o cabeçalho, e isso é aceito por causa da verificação
  acima.
- **Pagar.me fora do ar** na consulta → responde **503** para a Pagar.me
  reenviar depois.

| Evento | O que acontece |
| --- | --- |
| `order.paid` / `charge.paid` | Pedido → `paid`, e-mails ao cliente e à loja, push para os admins, salva a forma de pagamento (`paymentMethod`, `installments`). Pedido já cancelado que recebe pagamento é **estornado**. Evento repetido é ignorado. |
| `order.payment_failed` / `charge.payment_failed` | Reprovado pelo antifraude: estorna e mantém o pedido aberto. Recusado pelo banco: cancela o pedido se ainda aguardava pagamento. |
| `order.refunded` / `charge.refunded` | E-mail ao cliente avisando que o valor foi devolvido. |

## Cancelamento e estorno

[`lib/pagarmerefund.ts`](../src/lib/pagarmerefund.ts) (igual no admin) faz
`DELETE /charges/{id}` na Pagar.me:

- **Cobrança não paga** → é cancelada. **Cobrança paga** → é estornada.
- **Estorno primeiro:** o pedido só vira `canceled` **depois** de a Pagar.me
  aceitar. Se o estorno falhar, o pedido continua como está e a tela mostra o
  motivo.
- Resposta 2xx conta como estorno aceito, mesmo com a cobrança ainda em
  `processing` (no cartão o estorno leva um tempo). Se a Pagar.me recusar
  porque a cobrança já foi cancelada, o código confere o status da cobrança e da
  última transação antes de dar erro.
- O cliente só pode cancelar enquanto o pedido não foi enviado/concluído.

## Quantidades e unidades

| Unidade (`unidade` da API) | Quantidade aceita | Exemplo |
| --- | --- | --- |
| `UN` (unidade) | inteira, ≥ 1 | 3 unidades |
| `KG` (quilo) | quebrada, até 3 casas, ≥ 0,001 | 2,5 kg |
| `MT` (metro) | quebrada, até 3 casas, ≥ 0,001 | 0,4 m |

- O total de cada linha é calculado em centavos uma vez só
  (`lineTotalCents`, em [`utils/units.ts`](../src/utils/units.ts)).
- A Pagar.me só aceita quantidade inteira. Um item quebrado vai como `1 x valor
  da linha`, com a quantidade na descrição, por exemplo
  `ELETRODO 6013 (2,4 kg)`.

## Arquivos principais

| Arquivo | Responsabilidade |
| --- | --- |
| [`src/actions/pagarme.ts`](../src/actions/pagarme.ts) | Criar pedido, pagar com cartão e com Pix |
| [`src/actions/commerce.ts`](../src/actions/commerce.ts) | Carrinho, estoque, cancelamento pelo cliente |
| [`src/actions/orders.ts`](../src/actions/orders.ts) | Status do pedido (atualização automática da página) |
| [`src/app/webhooks/pagarme/route.ts`](../src/app/webhooks/pagarme/route.ts) | Webhook |
| [`src/lib/pagarmerefund.ts`](../src/lib/pagarmerefund.ts) | Cancelar/estornar cobrança |
| [`src/app/(client)/finalizarpagamento/`](../src/app/%28client%29/finalizarpagamento/) | Checkout e modal de pagamento |
| [`src/app/(client)/order/view/`](../src/app/%28client%29/order/view/) | Página do pedido |
