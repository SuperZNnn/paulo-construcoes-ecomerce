import { cache } from 'react';
import { QueryBarCodeCached } from '@/lib/lojabd';
import { isValidProductId } from '@/utils/security';

// cache(): generateMetadata e a página usam o mesmo resultado na mesma
// requisição, sem consultar a API da loja duas vezes.
export const getProduct = cache(async (codbarra: string) => {
    if (!isValidProductId(codbarra)) return null;

    const prodFind = await QueryBarCodeCached({ key: codbarra });
    if (!prodFind.success || !prodFind.data?.produtos?.length) return null;

    return prodFind.data.produtos[0] as any;
});
