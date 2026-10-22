'use server';

import axios, { AxiosError } from 'axios';
import { prisma } from './prisma';
import { getSignedImage } from '@/components/MainPage/ProductsContainer';

export async function QueryDatabase({
    key,
    token,
    retry = false,
}: {
    key: string;
    token?: string;
    retry?: boolean;
}) {
    let getToken = token;

    if (!getToken) {
        const find = await prisma.config.findUnique({
            where: { secret: process.env.BD_SECRET },
        });

        getToken = find?.lojaToken;
    }

    try {
        const response = await axios.get(
            `${process.env.BD_URL}/produtos-consulta?descricao=${key}`,
            {
                headers: {
                    Authorization: `Bearer ${getToken}`,
                },
            },
        );
        return { success: true, data: response.data, status: 200 };
    } catch (err) {
        const error = err as AxiosError;

        if (error.response?.status === 401 && !retry) {
            console.log('Token expirado, gerando novo token no provedor...');

            const newToken = await getNewToken();

            if (!newToken) {
                return {
                    success: false,
                    error: 'Falha ao gerar novo token de autenticação',
                    status: 401,
                };
            }

            return await QueryDatabase({ key, token: newToken, retry: true });
        }

        return {
            success: false,
            error: error.message,
            status: error.response?.status || 500,
        };
    }
}
export async function QueryBarCode({
    key,
    token,
    retry = false,
}: {
    key: string;
    token?: string;
    retry?: boolean;
}) {
    let getToken = token;

    if (!getToken) {
        const find = await prisma.config.findUnique({
            where: { secret: process.env.BD_SECRET },
        });

        getToken = find?.lojaToken;
    }

    try {
        const response = await axios.get(
            `${process.env.BD_URL}/produtos-consulta?codbarra=${key}`,
            {
                headers: {
                    Authorization: `Bearer ${getToken}`,
                },
            },
        );
        return { success: true, data: response.data, status: 200 };
    } catch (err) {
        const error = err as AxiosError;

        if (error.response?.status === 401 && !retry) {
            console.log('Token expirado, gerando novo token no provedor...');

            const newToken = await getNewToken();

            if (!newToken) {
                return {
                    success: false,
                    error: 'Falha ao gerar novo token de autenticação',
                    status: 401,
                };
            }

            return await QueryDatabase({ key, token: newToken, retry: true });
        }

        return {
            success: false,
            error: error.message,
            status: error.response?.status || 500,
        };
    }
}

const getNewToken = async (): Promise<string | null> => {
    const payload = {
        grant_type: 'client_credentials',
        client_id: process.env.PAULOBD_CLIENT_ID!,
        client_secret: process.env.PAULOBD_CLIENT_SECRET!,
        app_client_id: process.env.PAULOBD_CLIENT_APP_ID!,
    };

    try {
        const response = await axios.post(
            `${process.env.HOLDER_URL}/api/auth/token`,
            payload,
        );

        const newToken = response.data.access_token;

        await prisma.config.update({
            where: { secret: process.env.BD_SECRET },
            data: { lojaToken: newToken },
        });

        return newToken;
    } catch (err) {
        console.error('Erro crítico ao gerar novo token no provedor:', err);
        return null;
    }
};

/**
 * Recebe a descrição de um produto, testa contra as regras de Regex do banco
 * e retorna a imageKey correspondente (dando um console.log no processo).
 */
export async function getProductImageKey(
    descricaoProduto: string,
): Promise<string> {
    // 1. Normaliza a descrição do produto para maiúsculas (com segurança caso venha null/undefined)
    const descricaoLimpa = (descricaoProduto || '').toUpperCase();

    if (!descricaoLimpa) {
        return '/images/default_product.png';
    }

    // 2. Busca as regras ordenadas por maior prioridade e mais recentes primeiro
    const regras = await prisma.productImageRule.findMany({
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    });

    for (const regra of regras) {
        if (!regra.pattern) continue;

        const patternOriginal = regra.pattern.trim();
        const patternUpper = patternOriginal.toUpperCase();

        try {
            if (patternOriginal.includes('*')) {
                const regex = new RegExp(patternOriginal, 'i');
                if (regex.test(descricaoLimpa)) {
                    const signedUrl = await getSignedImage(
                        `patterns/${regra.imageKey}`,
                        true,
                    );
                    return signedUrl!;
                }
            } else {
                const palavras = patternUpper.split(/\s+/).filter(Boolean);

                // Verifica se TODAS as palavras do pattern aparecem na descrição (em qualquer ordem)
                const todasAsPalavrasPresentes = palavras.every((palavra) =>
                    descricaoLimpa.includes(palavra),
                );

                if (todasAsPalavrasPresentes) {
                    const signedUrl = await getSignedImage(
                        `patterns/${regra.imageKey}`,
                        true,
                    );
                    return signedUrl!;
                }
            }
        } catch (e) {
            // Fallback ultra-seguro caso ocorra qualquer erro
            if (descricaoLimpa.includes(patternUpper)) {
                const signedUrl = await getSignedImage(
                    `patterns/${regra.imageKey}`,
                    true,
                );
                return signedUrl!;
            }
        }
    }

    return '/images/default_product.png';
}
