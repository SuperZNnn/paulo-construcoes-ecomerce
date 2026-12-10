import { notFound, permanentRedirect } from 'next/navigation';
import { productHref } from '@/utils/slug';
import { getProduct } from './getproduct';

// Endereço antigo (/produto/[codbarra], usado em links já compartilhados e
// nos QR Codes): redireciona para o endereço com o slug do nome.
export const revalidate = 900;
export function generateStaticParams() {
    return [];
}

export default async function ProductRedirect({
    params,
}: {
    params: Promise<{ codbarra: string }>;
}) {
    const { codbarra } = await params;

    const prod = await getProduct(codbarra);
    if (!prod) notFound();

    const name = String(prod.descricao ?? '')
        .replace(/\*$/, '')
        .trim();
    permanentRedirect(productHref(prod.codbarra, name));
}
