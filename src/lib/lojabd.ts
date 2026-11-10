// SEGURANÇA: era 'use server' — QueryDatabase/QueryBarCode viravam endpoints
// públicos que aceitavam até o parâmetro `token` vindo do navegador.
// O componente cliente agora usa src/actions/products.ts.
import 'server-only';

import axios, { AxiosError } from 'axios';
import { unstable_cache } from 'next/cache';
import { prisma } from './prisma';
import { signS3Key } from './s3';

export type QueryResult =
    | { success: true; data: any; status: number }
    | { success: false; error: string; status: number };

type QueryParam = 'descricao' | 'codbarra' | 'grupo';

/** Tempo (s) que consultas de produto para EXIBIÇÃO ficam em cache. */
const PRODUCT_CACHE_SECONDS = 60;
/** Tempo (s) que regras/imagens de grupo ficam em cache. */
const IMAGE_CACHE_SECONDS = 300;
/** Evita que uma API lenta segure a função (e a cobrança) indefinidamente. */
const API_TIMEOUT_MS = 15_000;

// ---------------------------------------------------------------------------
// Token da API da loja
// ---------------------------------------------------------------------------
// PERFORMANCE: antes TODA consulta lia o token no banco (uma query a mais por
// produto). Agora fica em memória enquanto a instância estiver viva.

const globalForLoja = globalThis as unknown as {
    __lojaToken?: string;
    __lojaTokenRefresh?: Promise<string | null>;
};

async function getLojaToken(): Promise<string | undefined> {
    if (globalForLoja.__lojaToken) return globalForLoja.__lojaToken;

    const find = await prisma.config.findUnique({
        where: { secret: process.env.BD_SECRET },
        select: { lojaToken: true },
    });

    if (find?.lojaToken) globalForLoja.__lojaToken = find.lojaToken;
    return find?.lojaToken;
}

/** Chamado após um 401: tenta o token do banco (outra instância pode ter renovado) ou gera um novo. */
async function renewLojaToken(usedToken?: string): Promise<string | null> {
    globalForLoja.__lojaToken = undefined;

    const fromDb = await getLojaToken();
    if (fromDb && fromDb !== usedToken) return fromDb;

    // Várias consultas simultâneas com 401 geram UM token só.
    globalForLoja.__lojaTokenRefresh ??= getNewToken().finally(() => {
        globalForLoja.__lojaTokenRefresh = undefined;
    });
    return globalForLoja.__lojaTokenRefresh;
}

const getNewToken = async (): Promise<string | null> => {
    const payload = {
        grant_type: 'client_credentials',
        client_id: process.env.PAULOBD_CLIENT_ID!,
        client_secret: process.env.PAULOBD_CLIENT_SECRET!,
        app_client_id: process.env.PAULOBD_CLIENT_APP_ID!,
    };

    try {
        console.log('Token expirado, gerando novo token no provedor...');

        const response = await axios.post(
            `${process.env.HOLDER_URL}/api/auth/token`,
            payload,
            { timeout: API_TIMEOUT_MS },
        );

        const newToken = response.data.access_token;

        await prisma.config.update({
            where: { secret: process.env.BD_SECRET },
            data: { lojaToken: newToken },
        });

        globalForLoja.__lojaToken = newToken;
        return newToken;
    } catch (err) {
        console.error('Erro crítico ao gerar novo token no provedor:', err);
        return null;
    }
};

// ---------------------------------------------------------------------------
// Consultas à API da loja
// ---------------------------------------------------------------------------

async function queryProdutos(
    param: QueryParam,
    key: string,
    token?: string,
    retry = false,
): Promise<QueryResult> {
    const usedToken = token ?? (await getLojaToken());

    try {
        const response = await axios.get(
            // SEGURANÇA: encodeURIComponent impede injetar outros parâmetros
            // na API interna (ex.: key = "x&outro=valor").
            `${process.env.BD_URL}/produtos-consulta?${param}=${encodeURIComponent(key)}`,
            {
                headers: { Authorization: `Bearer ${usedToken}` },
                timeout: API_TIMEOUT_MS,
            },
        );
        return { success: true, data: response.data, status: 200 };
    } catch (err) {
        const error = err as AxiosError;

        if (error.response?.status === 401 && !retry) {
            const newToken = await renewLojaToken(usedToken);

            if (!newToken) {
                return {
                    success: false,
                    error: 'Falha ao gerar novo token de autenticação',
                    status: 401,
                };
            }

            return queryProdutos(param, key, newToken, true);
        }

        return {
            success: false,
            error: error.message,
            status: error.response?.status || 500,
        };
    }
}

type QueryArgs = { key: string; token?: string; retry?: boolean };

/**
 * Consultas SEM cache: use quando o dado precisa estar atualizado na hora
 * (conferir estoque, criar pedido, pagamento).
 */
export async function QueryDatabase({ key, token, retry }: QueryArgs) {
    return queryProdutos('descricao', key, token, retry);
}
export async function QueryBarCode({ key, token, retry }: QueryArgs) {
    return queryProdutos('codbarra', key, token, retry);
}
/** Produtos de um grupo (`grupo` = código ou parte do nome; até 500 por resposta). */
export async function QueryGroup({ key, token, retry }: QueryArgs) {
    return queryProdutos('grupo', key, token, retry);
}

// PERFORMANCE: versões com cache (compartilhado entre instâncias) para
// EXIBIÇÃO. A mesma consulta feita várias vezes em sequência (página
// inicial, página do produto, imagem de prévia, histórico...) vai uma vez
// só para a API a cada PRODUCT_CACHE_SECONDS. Falhas não ficam em cache.
class QueryFailed extends Error {
    constructor(public result: QueryResult) {
        super('query failed');
    }
}

function cachedQuery(param: QueryParam) {
    const run = unstable_cache(
        async (key: string) => {
            const res = await queryProdutos(param, key);
            if (!res.success) throw new QueryFailed(res);
            return res.data;
        },
        ['loja-produtos', param],
        { revalidate: PRODUCT_CACHE_SECONDS, tags: ['loja-produtos'] },
    );

    return async ({ key }: { key: string }): Promise<QueryResult> => {
        try {
            return { success: true, data: await run(key), status: 200 };
        } catch (err) {
            if (err instanceof QueryFailed) return err.result;
            return {
                success: false,
                error: (err as Error)?.message ?? 'Erro',
                status: 500,
            };
        }
    };
}

export const QueryDatabaseCached = cachedQuery('descricao');
export const QueryBarCodeCached = cachedQuery('codbarra');
export const QueryGroupCached = cachedQuery('grupo');

// ---------------------------------------------------------------------------
// Imagens dos produtos
// ---------------------------------------------------------------------------

/** Normaliza o nome do grupo (é assim que ele fica salvo no banco). */
export function normalizeGroupName(grupo: unknown): string {
    return typeof grupo === 'string' ? grupo.trim().toUpperCase() : '';
}

const DEFAULT_IMAGE = '/images/default_product.png';

// Tabelas pequenas e que mudam pouco (só pelo admin): cache de 5 min.
const getImageRules = unstable_cache(
    () =>
        prisma.productImageRule.findMany({
            orderBy: [{ priority: 'desc' }, { pattern: 'asc' }],
            select: { pattern: true, imageKey: true },
        }),
    ['product-image-rules'],
    { revalidate: IMAGE_CACHE_SECONDS, tags: ['product-images'] },
);

const getGroupImages = unstable_cache(
    () =>
        prisma.productGroupImage.findMany({
            select: { grupo: true, imageKey: true },
        }),
    ['product-group-images'],
    { revalidate: IMAGE_CACHE_SECONDS, tags: ['product-images'] },
);

type Matcher = (descricaoLimpa: string) => boolean;

/** Compila as regras de pattern uma vez por lote (antes: a cada produto). */
function compileRules(rules: { pattern: string; imageKey: string }[]) {
    const compiled: { match: Matcher; imageKey: string }[] = [];

    for (const regra of rules) {
        if (!regra.pattern) continue;

        const patternOriginal = regra.pattern.trim();
        const patternUpper = patternOriginal.toUpperCase();

        let match: Matcher;
        if (patternOriginal.includes('*')) {
            try {
                const regex = new RegExp(
                    patternOriginal
                        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
                        .replace(/\*/g, '.*'),
                    'i',
                );
                match = (d) => regex.test(d);
            } catch (e) {
                console.error(`❌ ERRO na regra ${patternUpper}:`, e);
                match = (d) => d.includes(patternUpper);
            }
        } else {
            const palavras = patternUpper.split(/\s+/).filter(Boolean);
            match = (d) => palavras.every((palavra) => d.includes(palavra));
        }

        compiled.push({ match, imageKey: regra.imageKey });
    }

    return compiled;
}

export type ProductImageInput = {
    codbarra: string | null | undefined;
    descricao: string;
    /** Campo 'grupo' da API. `undefined` = consultar a API pelo codbarra. */
    grupo?: string | null;
};

/**
 * Retorna as URLs das imagens de VÁRIOS produtos de uma vez, com a regra:
 *  1. Imagem própria do codbarra (ProductImage)        -> 'product/(key)';
 *  2. Imagem do grupo do produto (ProductGroupImage)   -> 'group/(key)';
 *  3. Regras de pattern pela descrição                 -> 'patterns/(key)';
 *  4. Imagem padrão.
 *
 * PERFORMANCE: antes era 1 a 3 queries por produto (uma listagem de 100
 * produtos = até 300 queries). Agora são no máximo 3 queries por lote, e
 * duas delas vêm de cache.
 */
export async function getProductImageKeys(
    items: ProductImageInput[],
): Promise<string[]> {
    if (items.length === 0) return [];

    const codes = [
        ...new Set(
            items.map((i) => (i.codbarra ? String(i.codbarra) : '')).filter(Boolean),
        ),
    ];

    const [ownImages, groupImages, rules] = await Promise.all([
        codes.length
            ? prisma.productImage.findMany({
                  where: { codbarra: { in: codes } },
                  select: { codbarra: true, imageKey: true },
              })
            : [],
        getGroupImages(),
        getImageRules(),
    ]);

    const ownMap = new Map(ownImages.map((i) => [i.codbarra, i.imageKey]));
    const groupMap = new Map(groupImages.map((g) => [g.grupo, g.imageKey]));
    let compiled: ReturnType<typeof compileRules> | undefined;

    return Promise.all(
        items.map(async ({ codbarra, descricao, grupo }) => {
            const code = codbarra ? String(codbarra) : '';

            const own = code && ownMap.get(code);
            if (own) return signS3Key(`product/${own}`);

            if (groupMap.size > 0) {
                const groupName =
                    grupo !== undefined
                        ? normalizeGroupName(grupo)
                        : await resolveGroupByCode(code);
                const groupKey = groupName && groupMap.get(groupName);
                if (groupKey) return signS3Key(`group/${groupKey}`);
            }

            const descricaoLimpa = (descricao || '').toUpperCase().trim();
            if (!descricaoLimpa) return DEFAULT_IMAGE;

            compiled ??= compileRules(rules);
            const regra = compiled.find((r) => r.match(descricaoLimpa));
            if (regra) return signS3Key(`patterns/${regra.imageKey}`);

            return DEFAULT_IMAGE;
        }),
    );
}

async function resolveGroupByCode(codbarra: string): Promise<string> {
    if (!codbarra) return '';
    const found = await QueryBarCodeCached({ key: codbarra }).catch(() => null);
    return found?.success
        ? normalizeGroupName(found.data?.produtos?.[0]?.grupo)
        : '';
}

/** Versão de um produto só (mesma regra de getProductImageKeys). */
export async function getProductImageKey(
    codbarra: string | null | undefined,
    descricaoProduto: string,
    grupo?: string | null,
): Promise<string> {
    const [image] = await getProductImageKeys([
        { codbarra, descricao: descricaoProduto, grupo },
    ]);
    return image;
}
