'use server';

import { prisma } from '@/lib/prisma';
import { getSession } from './auth';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { verifyToken } from '@/lib/tokens';
import { randomUUID } from 'crypto';

export type CartData = { productId: string; quantity: number; id: string };

export async function verifyQuant(productId: string) {
    try {
        const findProduct = await prisma.products.findUnique({
            where: {
                id: productId,
            },
        });
        if (!findProduct)
            return {
                success: false,
                status: 404,
            };

        return {
            success: true,
            status: 200,
            data: {
                quantity: findProduct.estoque,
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

    const session = await getSession();

    if (session.success) {
        // Pessoa logada:
        // lógica será implementada posteriormente.
        return { success: false };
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

    if (newQuantity > validateQuant.data.quantity) {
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
    try {
        const session = await getSession();

        // 1. Usuário LOGADO
        if (session.success) {
            // TODO: Implementar atualização do carrinho no Banco de Dados para usuário autenticado
            // Exemplo: await prisma.cart.update(...)

            return {
                success: true,
                status: 200,
                message: 'Carrinho do usuário atualizado no banco',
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
    const findProduct = await prisma.products.findUnique({
        where: { id },
    });
    if (!findProduct)
        return {
            status: 404,
            success: false,
        };

    return {
        status: 200,
        success: true,

        data: findProduct,
    };
}
