import { prisma } from '@/lib/prisma';

/** Indica se a loja está aberta para novos pedidos (padrão: aberta). */
export async function getLojaAberta() {
    const config = await prisma.config.findUnique({
        where: { secret: process.env.BD_SECRET },
        select: { lojaAberta: true },
    });

    return config?.lojaAberta ?? true;
}

/** Indica se o container "Mais vendidos" aparece na página inicial (padrão: sim). */
export async function getMostrarMaisVendidos() {
    const config = await prisma.config.findUnique({
        where: { secret: process.env.BD_SECRET },
        select: { mostrarMaisVendidos: true },
    });

    return config?.mostrarMaisVendidos ?? true;
}
