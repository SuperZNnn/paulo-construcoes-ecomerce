// SEGURANÇA: era 'use server' — QueryDatabase/QueryBarCode viravam endpoints
// públicos que aceitavam até o parâmetro `token` vindo do navegador.
// O componente cliente agora usa src/actions/products.ts.
import 'server-only';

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
            // SEGURANÇA: encodeURIComponent impede injetar outros parâmetros
            // na API interna (ex.: key = "x&outro=valor").
            `${process.env.BD_URL}/produtos-consulta?descricao=${encodeURIComponent(key)}`,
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
            `${process.env.BD_URL}/produtos-consulta?codbarra=${encodeURIComponent(key)}`,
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

            // Correção: aqui chamava QueryDatabase (busca por descrição) por engano.
            return await QueryBarCode({ key, token: newToken, retry: true });
        }

        return {
            success: false,
            error: error.message,
            status: error.response?.status || 500,
        };
    }
}

/** Produtos de um grupo (`grupo` = código ou parte do nome; até 500 por resposta). */
export async function QueryGroup({
    key,
    token,
    retry = false,
}: {
    key: string;
    token?: string;
    retry?: boolean;
}): Promise<
    | { success: true; data: any; status: number }
    | { success: false; error: string; status: number }
> {
    let getToken = token;

    if (!getToken) {
        const find = await prisma.config.findUnique({
            where: { secret: process.env.BD_SECRET },
        });

        getToken = find?.lojaToken;
    }

    try {
        const response = await axios.get(
            `${process.env.BD_URL}/produtos-consulta?grupo=${encodeURIComponent(key)}`,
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
            const newToken = await getNewToken();

            if (!newToken) {
                return {
                    success: false,
                    error: 'Falha ao gerar novo token de autenticação',
                    status: 401,
                };
            }

            return await QueryGroup({ key, token: newToken, retry: true });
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

/** Normaliza o nome do grupo (é assim que ele fica salvo no banco). */
export function normalizeGroupName(grupo: unknown): string {
    return typeof grupo === 'string' ? grupo.trim().toUpperCase() : '';
}

/**
 * Descobre o grupo do produto. Se `grupo` veio (mesmo vazio/null), usa ele;
 * se veio `undefined`, consulta a API pelo codbarra.
 */
async function resolveGroup(
    codbarra: string | null | undefined,
    grupo: string | null | undefined,
): Promise<string> {
    if (grupo !== undefined) return normalizeGroupName(grupo);
    if (!codbarra) return '';

    const found = await QueryBarCode({ key: String(codbarra) }).catch(
        () => null,
    );
    return normalizeGroupName(found?.data?.produtos?.[0]?.grupo);
}

/**
 * Retorna a URL assinada da imagem de um produto, nesta ordem:
 *  1. Imagem própria do codbarra (ProductImage)        -> 'product/(key)';
 *  2. Imagem do grupo do produto (ProductGroupImage)   -> 'group/(key)';
 *  3. Regras de pattern pela descrição                 -> 'patterns/(key)';
 *  4. Imagem padrão.
 *
 * `grupo`: passe o campo 'grupo' da API quando já tiver o produto em mãos;
 * se omitido, o grupo é consultado na API pelo codbarra.
 */
export async function getProductImageKey(
    codbarra: string | null | undefined,
    descricaoProduto: string,
    grupo?: string | null,
): Promise<string> {
    if (codbarra) {
        const ownImage = await prisma.productImage.findUnique({
            where: { codbarra: String(codbarra) },
        });
        if (ownImage) {
            const signedUrl = await getSignedImage(
                `product/${ownImage.imageKey}`,
                true,
            );
            return signedUrl!;
        }
    }

    const groupName = await resolveGroup(codbarra, grupo);
    if (groupName) {
        const groupImage = await prisma.productGroupImage.findUnique({
            where: { grupo: groupName },
        });
        if (groupImage) {
            const signedUrl = await getSignedImage(
                `group/${groupImage.imageKey}`,
                true,
            );
            return signedUrl!;
        }
    }

    const descricaoLimpa = (descricaoProduto || '').toUpperCase().trim();

    if (!descricaoLimpa) {
        return '/images/default_product.png';
    }

    const regras = await prisma.productImageRule.findMany({
        orderBy: [{ priority: 'desc' }, { pattern: 'asc' }],
    });

    for (const regra of regras) {
        if (!regra.pattern) continue;

        const patternOriginal = regra.pattern.trim();
        const patternUpper = patternOriginal.toUpperCase();

        try {
            if (patternOriginal.includes('*')) {
                const regexSafePattern = patternOriginal
                    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
                    .replace(/\*/g, '.*');

                const regex = new RegExp(regexSafePattern, 'i');
                const matchRegex = regex.test(descricaoLimpa);

                if (matchRegex) {
                    console.log(`✅ MATCH POR REGEX na regra: ${patternUpper}`);
                    const signedUrl = await getSignedImage(
                        `patterns/${regra.imageKey}`,
                        true,
                    );
                    return signedUrl!;
                }
            } else {
                const palavras = patternUpper.split(/\s+/).filter(Boolean);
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
            console.error(`❌ ERRO na regra ${patternUpper}:`, e);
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
