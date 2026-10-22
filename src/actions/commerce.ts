'use server';

import { prisma } from '@/lib/prisma';
import { getSession } from './auth';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { verifyToken } from '@/lib/tokens';
import { randomUUID } from 'crypto';
import { getSignedImage } from '@/components/MainPage/ProductsContainer';
import { getProductImageKey, QueryBarCode } from '@/lib/lojabd';
import { Products } from '@/generated/prisma/client';

export type CartData = { productId: string; quantity: number; id: string };

export async function verifyQuant(productId: string) {
    try {
        const prodFind = await QueryBarCode({ key: productId });
        if (prodFind.data.produtos.length === 0)
            return {
                status: 404,
                success: false,
            };

        return {
            success: true,
            status: 200,
            data: {
                quantity: prodFind.data.produtos[0].qtddisponivel,
            },
        };
    } catch {
        return {
            status: 500,
            success: false,
        };
    }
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
    const session = await getSession();

    if (session.success) {
        if (!session.success) {
            return session;
        }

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
        const newQuantity = currentQuantity + quant;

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

    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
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
        });

        if (result.success) {
            const cartData = result.data as {
                cart: CartData[];
            };

            cart = cartData.cart;
        }
    }

    const existingProduct = cart.find((item) => item.productId === product);

    const newQuantity = existingProduct
        ? existingProduct.quantity + quant
        : quant;

    if (newQuantity > availableStock) {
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
        newCart = [
            ...cart,
            {
                id: randomUUID(),
                productId: product,
                quantity: quant,
            },
        ];
    }

    const signedCart = jwt.sign(
        {
            cart: newCart,
        },
        jwtSecret,
        {
            expiresIn: '15m',
        },
    );

    cookieStore.set({
        name: 'cart',
        value: signedCart,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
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

export async function updateCart(newCart: CartData[]) {
    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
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
        const session = await getSession();

        if (session.success) {
            if (!session.success) {
                return session;
            }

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

        const signedCart = jwt.sign({ cart: newCart }, jwtSecret, {
            expiresIn: '15m',
        });

        cookieStore.set({
            name: 'cart',
            value: signedCart,
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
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
    const findProduct = await QueryBarCode({ key: id });
    if (!findProduct.data || findProduct.data.produtos.length === 0)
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
        image: await getProductImageKey(prod.descricao),
        code: prod.codbarra,
        type: 'abracadeiras',
        sells: 0,
        details: { marca: prod.fabricante },
        needsRestock: false,
    };

    return {
        status: 200,
        success: true,

        data,
    };
}

export async function getCartJwt() {
    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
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
                });

                if (result.success) {
                    const cartData = result.data as {
                        cart: CartData[];
                    };
                    cart = cartData.cart;
                }
            }
        }

        if (cart.length === 0) {
            return {
                status: 400,
                success: false,
            };
        }

        const token = jwt.sign({ cart }, jwtSecret, { expiresIn: '1h' });

        return {
            success: true,
            status: 200,
            data: {
                token,
                cart,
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

export async function deleteOrder(id: string) {
    await prisma.order.update({
        where: { id },
        data: {
            status: 'canceled'
        }
    });
}
