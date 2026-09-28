import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';

export async function GET() {
    // await prisma.products.update({
    //     where: {
    //         id: '3754873'
    //     },
    //     data: {
    //         prices: {
    //             price: 5.00,
    //             promo: 7.50,

    //         }
    //     }
    // })

    return NextResponse.json({ message: 'sucesso' }, { status: 200 });
}
