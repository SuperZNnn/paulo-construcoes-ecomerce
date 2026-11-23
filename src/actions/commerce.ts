'use server';

import { prisma } from '@/lib/prisma';
import { getSession } from './auth';
import { cookies } from 'next/headers';
import { signToken, verifyToken } from '@/lib/tokens';
import { randomUUID } from 'crypto';
import {
    getProductImageKey,
    getProductImageKeys,
    QueryBarCode,
} from '@/lib/lojabd';
import { Products } from '@/generated/prisma/client';
import { revalidatePath } from 'next/cache';
import { refundPagarmeCharge } from '@/lib/pagarmerefund';
import { sendEmail } from '@/lib/mailer';
import { OrderStatus } from '@/utils/emailgenerator';
import { isValidQuantity, normalizeUnit, roundQty } from '@/utils/units';
import {
    isValidProductId,
    MAX_CART_ITEMS,
    MAX_ITEM_QUANTITY,
    normalizeCart,
} from '@/utils/security';

export type CartData = { productId: string; quantity: number; id: string };

export async function verifyQuant(productId: string) {
    // SEGURANÇA: valida o id antes de mandar para a API interna.
    if (!isValidProductId(productId))
        return {
            status: 400,
            success: false,
        };

    try {
        const prodFind = await QueryBarCode({ key: productId });
        if (!prodFind.success || prodFind.data.produtos.length === 0)
            return {
                status: 404,
                success: false,
            };

        return {
            success: true,
            status: 200,
            data: {
                quantity: prodFind.data.produtos[0].qtddisponivel,
                unit: normalizeUnit(prodFind.data.produtos[0].unidade),
            },
        };
    } catch {
        return {
            status: 500,
            success: false,
        };
    }
}

/**
 * SEGURANÇA: confere se cada item do carrinho existe e tem estoque suficiente.
 * Antes o updateCart salvava qualquer quantidade sem consultar o estoque.
 */
async function checkCartStock(cart: CartData[]) {
    // PERFORMANCE: consultas em paralelo (antes uma de cada vez).
    const stocks = await Promise.all(
        cart.map((item) => verifyQuant(item.productId)),
    );
    return cart.every((item, i) => {
        const stock = stocks[i];
        return (
            stock.success &&
            stock.data &&
            // Unidade: só inteiro. Kg/metro: aceita quebrado.
            isValidQuantity(item.quantity, stock.data.unit) &&
            item.quantity <= stock.data.quantity
        );
    });
}

export async function EraseCookie() {
    (await cookies()).delete('cart');

    return {
        success: true,
        status: 200,
    };
}

export async function addProductToCart({
    product,
    quant,
}: {
    product: string;
    quant: number;
}) {
    // SEGURANÇA: antes aceitava quantidade negativa, fracionária ou NaN.
    // Formato geral aqui; inteiro x quebrado é conferido com a unidade do
    // produto logo abaixo.
    if (
        !isValidProductId(product) ||
        !isValidQuantity(quant, 'KG') ||
        quant > MAX_ITEM_QUANTITY
    ) {
        return {
            success: false,
            status: 400,
            data: {
                code: 'INVALID_DATA',
            },
        };
    }

    const validateQuant = await verifyQuant(product);

    if (!validateQuant.success || !validateQuant.data) {
        return {
            success: false,
            status: validateQuant.status,
            data: {
                code: 'PRODUCT_NOT_FOUND',
            },
        };
    }

    const availableStock = validateQuant.data.quantity;
    const unit = validateQuant.data.unit;

    // Produto por unidade: só quantidade inteira.
    if (!isValidQuantity(quant, unit)) {
        return {
            success: false,
            status: 400,
            data: { code: 'INVALID_DATA' },
        };
    }
    const session = await getSession();

    if (session.success) {
        const sessionData = session.data as {
            email: string;
        };

        const userEmail = sessionData.email;

        const existingCartItem = await prisma.clientCart.findFirst({
            where: {
                userEmail,
                productId: product,
            },
        });

        const currentQuantity = existingCartItem
            ? existingCartItem.quantity
            : 0;
        const newQuantity = roundQty(currentQuantity + quant);

        if (newQuantity > availableStock) {
            return {
                success: false,
                status: 409,
                data: {
                    code: 'INSUFFICIENT_STOCK',
                },
            };
        }

        if (existingCartItem) {
            await prisma.clientCart.update({
                where: { id: existingCartItem.id },
                data: { quantity: newQuantity },
            });
        } else {
            // SEGURANÇA: limite de itens diferentes no carrinho.
            const count = await prisma.clientCart.count({
                where: { userEmail },
            });
            if (count >= MAX_CART_ITEMS)
                return {
                    success: false,
                    status: 409,
                    data: { code: 'CART_FULL' },
                };

            await prisma.clientCart.create({
                data: {
                    productId: product,
                    quantity: quant,
                    userEmail,
                },
            });
        }

        const userCart = await prisma.clientCart.findMany({
            where: { userEmail },
        });

        return {
            status: 200,
            success: true,
            data: {
                cart: userCart,
            },
        };
    }

    if (!process.env.JWT_SECRET) {
        return {
            success: false,
            status: 500,
            data: {
                code: 'INVALID_SECRET',
                message: 'Secret do JWT não está definida',
            },
        };
    }

    const cookieStore = await cookies();
    const cartToken = cookieStore.get('cart');

    let cart: CartData[] = [];

    if (cartToken) {
        const result = await verifyToken({
            token: cartToken.value,
            typ: 'cart',
        });

        if (result.success) {
            const cartData = result.data as {
                cart: CartData[];
            };

            cart = normalizeCart(cartData.cart) ?? [];
        }
    }

    const existingProduct = cart.find((item) => item.productId === product);

    const newQuantity = existingProduct
        ? roundQty(existingProduct.quantity + quant)
        : quant;

    if (newQuantity > availableStock || newQuantity > MAX_ITEM_QUANTITY) {
        return {
            success: false,
            status: 409,
            data: {
                code: 'INSUFFICIENT_STOCK',
            },
        };
    }

    let newCart: CartData[];

    if (existingProduct) {
        newCart = cart.map((item) =>
            item.productId === product
                ? {
                      ...item,
                      quantity: newQuantity,
                  }
                : item,
        );
    } else {
        if (cart.length >= MAX_CART_ITEMS)
            return {
                success: false,
                status: 409,
                data: { code: 'CART_FULL' },
            };

        newCart = [
            ...cart,
            {
                id: randomUUID(),
                productId: product,
                quantity: quant,
            },
        ];
    }

    const signedCart = signToken({ cart: newCart }, 'cart', '15m');

    cookieStore.set({
        name: 'cart',
        value: signedCart,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 15,
    });

    return {
        status: 200,
        success: true,
        data: {
            cart: newCart,
        },
    };
}

export async function updateCart(rawCart: CartData[]) {
    if (!process.env.JWT_SECRET) {
        return {
            success: false,
            status: 500,
            data: {
                code: 'INVALID_SECRET',
                message: 'Secret do JWT não está definida',
            },
        };
    }

    // SEGURANÇA: o carrinho vem do navegador. Antes era assinado/salvo como
    // veio (quantidade negativa, fracionária, sem checar estoque), o que
    // permitia manipular o valor total do pedido.
    const newCart = normalizeCart(rawCart);
    if (!newCart) {
        return {
            success: false,
            status: 400,
            message: 'Carrinho inválido',
        };
    }

    try {
        if (!(await checkCartStock(newCart))) {
            return {
                success: false,
                status: 409,
                message: 'Estoque insuficiente',
            };
        }

        const session = await getSession();

        if (session.success) {
            const sessionData = session.data as {
                email: string;
            };

            const userEmail = sessionData.email;

            await prisma.$transaction(async (tx) => {
                if (newCart.length === 0) {
                    await tx.clientCart.deleteMany({
                        where: { userEmail },
                    });
                    return;
                }

                const updatedProductIds = newCart.map((item) => item.productId);
                await tx.clientCart.deleteMany({
                    where: {
                        userEmail,
                        productId: { notIn: updatedProductIds },
                    },
                });

                for (const item of newCart) {
                    const existingItem = await tx.clientCart.findFirst({
                        where: {
                            userEmail,
                            productId: item.productId,
                        },
                    });

                    if (existingItem) {
                        await tx.clientCart.update({
                            where: { id: existingItem.id },
                            data: { quantity: item.quantity },
                        });
                    } else {
                        await tx.clientCart.create({
                            data: {
                                productId: item.productId,
                                quantity: item.quantity,
                                userEmail,
                            },
                        });
                    }
                }
            });

            const updatedDbCart = await prisma.clientCart.findMany({
                where: { userEmail },
            });

            return {
                success: true,
                status: 200,
                message: 'Carrinho do usuário atualizado no banco',
                data: { cart: updatedDbCart },
            };
        }

        const cookieStore = await cookies();

        if (newCart.length === 0) {
            cookieStore.delete('cart');
            return {
                success: true,
                status: 200,
                data: { cart: [] },
            };
        }

        const signedCart = signToken({ cart: newCart }, 'cart', '15m');

        cookieStore.set({
            name: 'cart',
            value: signedCart,
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 15,
        });

        return {
            success: true,
            status: 200,
            data: { cart: newCart },
        };
    } catch (error) {
        return {
            success: false,
            status: 500,
            message: 'Erro interno ao atualizar o carrinho',
        };
    }
}

export async function getProductInfo(id: string) {
    // SEGURANÇA: valida o id antes de mandar para a API interna.
    if (!isValidProductId(id))
        return {
            status: 404,
            success: false,
        };

    const findProduct = await QueryBarCode({ key: id });
    if (
        !findProduct.success ||
        !findProduct.data ||
        findProduct.data.produtos.length === 0
    )
        return {
            status: 404,
            success: false,
        };

    const prod = findProduct.data.produtos[0];

    const data: Products = {
        id: `${prod.codbarra}`,
        productName: prod.descricao,
        slug: '',
        estoque: prod.qtddisponivel,
        prices: { price: prod.valorminimo, promo: prod.valor },
        image: await getProductImageKey(
            prod.codbarra,
            prod.descricao,
            prod.grupo ?? null,
        ),
        code: prod.codbarra,
        type: 'abracadeiras',
        sells: 0,
        details: { marca: prod.fabricante, unidade: normalizeUnit(prod.unidade) },
        needsRestock: false,
    };

    return {
        status: 200,
        success: true,

        data,
    };
}

/**
 * PERFORMANCE: o carrinho chamava getProductInfo uma vez por item (uma
 * invocação de função por produto). Agora é uma chamada para todos.
 * Retorna um mapa id -> produto; ids sem produto vêm como null.
 */
export async function getProductsInfo(
    ids: string[],
): Promise<Record<string, Products | null>> {
    if (!Array.isArray(ids)) return {};

    const unique = [...new Set(ids)]
        .filter((id) => typeof id === 'string')
        .slice(0, MAX_CART_ITEMS);

    const found = await Promise.all(
        unique.map(async (id) => {
            if (!isValidProductId(id)) return null;
            const res = await QueryBarCode({ key: id }).catch(() => null);
            if (!res?.success || !res.data?.produtos?.length) return null;
            return res.data.produtos[0];
        }),
    );

    const images = await getProductImageKeys(
        found.map((prod) => ({
            codbarra: prod?.codbarra ?? null,
            descricao: prod?.descricao ?? '',
            grupo: prod ? (prod.grupo ?? null) : null,
        })),
    );

    const result: Record<string, Products | null> = {};
    unique.forEach((id, i) => {
        const prod = found[i];
        result[id] = prod
            ? {
                  id: `${prod.codbarra}`,
                  productName: prod.descricao,
                  slug: '',
                  estoque: prod.qtddisponivel,
                  prices: { price: prod.valorminimo, promo: prod.valor },
                  image: images[i],
                  code: prod.codbarra,
                  type: 'abracadeiras',
                  sells: 0,
                  details: { marca: prod.fabricante, unidade: normalizeUnit(prod.unidade) },
                  needsRestock: false,
              }
            : null;
    });

    return result;
}

export async function getCartJwtCC({ cart: rawCart }: { cart: CartData[] }) {
    if (!process.env.JWT_SECRET) {
        return {
            success: false,
            status: 500,
            data: {
                code: 'INVALID_SECRET',
                message: 'Secret do JWT não está definida',
            },
        };
    }

    // SEGURANÇA: antes assinava QUALQUER carrinho enviado pelo cliente.
    const cart = normalizeCart(rawCart);
    if (!cart || cart.length === 0) {
        return {
            status: 400,
            success: false,
        };
    }

    if (!(await checkCartStock(cart))) {
        return {
            status: 409,
            success: false,
        };
    }

    const token = signToken({ cart }, 'cart', '1h');

    return {
        success: true,
        status: 200,
        data: {
            token,
            cart,
        },
    };
}

export async function getCartJwt() {
    if (!process.env.JWT_SECRET) {
        return {
            success: false,
            status: 500,
            data: {
                code: 'INVALID_SECRET',
                message: 'Secret do JWT não está definida',
            },
        };
    }

    try {
        let cart: CartData[] = [];

        const session = await getSession();

        if (session.success) {
            const sessionData = session.data as {
                email: string;
            };

            const userEmail = sessionData.email;

            const findCart = await prisma.clientCart.findMany({
                where: { userEmail: userEmail },
                select: {
                    id: true,
                    productId: true,
                    quantity: true,
                },
            });

            cart = findCart;
        } else {
            const cookieStore = await cookies();
            const cartToken = cookieStore.get('cart');

            if (cartToken) {
                const result = await verifyToken({
                    token: cartToken.value,
                    typ: 'cart',
                });

                if (result.success) {
                    const cartData = result.data as {
                        cart: CartData[];
                    };
                    cart = cartData.cart;
                }
            }
        }

        // SEGURANÇA: revalida antes de gerar o token do checkout.
        const safeCart = normalizeCart(cart);
        if (!safeCart || safeCart.length === 0) {
            return {
                status: 400,
                success: false,
            };
        }

        const token = signToken({ cart: safeCart }, 'cart', '1h');

        return {
            success: true,
            status: 200,
            data: {
                token,
                cart: safeCart,
            },
        };
    } catch {
        return {
            success: false,
            status: 500,
            message: 'Erro interno ao gerar JWT do carrinho',
        };
    }
}

// SEGURANÇA: a função deleteOrder(id) foi REMOVIDA. Ela era uma server action
// sem nenhuma autenticação: qualquer pessoa com o ID cancelava o pedido.
// Use CancelOrder(orderId, cancelKey), que exige a chave do pedido.

// SEGURANÇA: status em que o cliente ainda pode cancelar. Antes o servidor
// cancelava e ESTORNAVA até pedidos já enviados/concluídos (o botão só
// sumia na tela, mas a action aceitava).
const CUSTOMER_CANCELABLE = ['pending', 'pay_pending', 'paid'] as const;

export async function CancelOrder(orderId: string, permissionKey: string) {
    if (typeof orderId !== 'string' || typeof permissionKey !== 'string')
        return {
            status: 400,
            success: false,
        };

    try {
        const findOrder = await prisma.order.findUnique({
            where: { cancelKey: permissionKey, id: orderId },
        });
        if (!findOrder)
            return {
                status: 404,
                success: false,
            };

        if (
            !(CUSTOMER_CANCELABLE as readonly string[]).includes(
                findOrder.status,
            )
        )
            return { status: 409, success: false };
        // 'PROCESSING': há um pagamento em andamento agora.
        if (findOrder.pagarmeid === 'PROCESSING')
            return {
                status: 409,
                success: false,
                error: 'Há um pagamento em andamento. Tente de novo em instantes.',
            };

        // ESTORNO PRIMEIRO (antes vinha depois, com o erro só no log: o pedido
        // ficava cancelado e o dinheiro não voltava). Se falhar, o pedido NÃO
        // é cancelado e o cliente vê a mensagem.
        if (findOrder.pagarmeid) {
            const refund = await refundPagarmeCharge(findOrder.pagarmeid);
            if (!refund.ok)
                return {
                    status: 502,
                    success: false,
                    error: 'Não foi possível estornar o pagamento agora. Tente novamente ou fale com a loja.',
                };
        }

        // SEGURANÇA: update condicional pelo status (evita corrida entre o
        // cliente cancelar e o admin marcar como enviado ao mesmo tempo).
        const updated = await prisma.order.updateMany({
            where: {
                id: orderId,
                cancelKey: permissionKey,
                status: { in: [...CUSTOMER_CANCELABLE] },
            },
            data: { status: 'canceled' },
        });
        if (updated.count === 0)
            return {
                status: 409,
                success: false,
            };

        const order = { ...findOrder, status: 'canceled' as const };

        revalidatePath('/order/view');

        // Aviso à loja: falha aqui não desfaz o cancelamento.
        await Promise.allSettled([
            sendEmail({
                message: OrderStatus({
                    name: '',
                    token: order.cancelKey,
                    id: order.id,
                    diffMessage: `O cliente cancelou o Pedido!`,
                    diffTitle: 'Pedido Cancelado!',
                    cancel: true,
                }),
                toLoja: true,
                title: 'Pedido cancelado pelo cliente!',
            }),
        ]);

        return {
            status: 200,
            success: true,
        };
    } catch {
        return {
            status: 500,
            success: false,
        };
    }
}
