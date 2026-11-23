'use client';

import QuantitySelector from '@/components/QuantitySelector';
import styles from './productpage.module.css';
import { Products } from '@/generated/prisma/client';
import { useToasts } from '@/hooks/useToasts/useToasts';
import {
    addProductToCart,
    getCartJwtCC,
    verifyQuant,
} from '@/actions/commerce';
import { useRouter } from 'nextjs-toploader/app';
import { unitFromDetails } from '@/utils/units';

export default function CheckoutActions({ product }: { product: Products }) {
    const { addToast } = useToasts();
    const router = useRouter();
    const unit = unitFromDetails(product.details);

    const addToCart = async () => {
        const quantity = await verifyQuant(product.id);
        if (!quantity.success) {
            addToast({ text: 'Erro ao adicionar item!', type: 'err' });
            return;
        }

        if (
            quantity.data!.quantity <
            Number(document.querySelector<HTMLInputElement>('#quantity')!.value)
        ) {
            addToast({ text: 'Quantidade indisponível!', type: 'err' });
            return;
        }

        const response = await addProductToCart({
            quant: Number(
                document.querySelector<HTMLInputElement>('#quantity')!.value,
            ),
            product: product.id,
        });

        if (!response.success) {
            if (response.status === 409) {
                addToast({ text: 'Estoque insuficiente!', type: 'err' });
                return;
            }

            addToast({ text: 'Erro ao adicionar ao carrinho!', type: 'err' });
            return;
        } else if (response.success) {
            addToast({ text: 'Item adicionado ao carrinho!', type: 'success' });
        }
    };

    return (
        <div className={styles.payment}>
            <div className={styles.quantity}>
                <label htmlFor='quantity'>
                    {unit === 'KG'
                        ? 'Quantos quilos?'
                        : unit === 'MT'
                          ? 'Quantos metros?'
                          : 'Quantidade'}
                </label>
                <QuantitySelector stock={product.estoque} unit={unit} />
                {unit !== 'UN' && (
                    <small>Aceita quebrado: 0,5 / 2,4…</small>
                )}
            </div>

            <div className={styles.buy_buttons}>

            <button
                type='button'
                className='simple_button primary_button'
                disabled={product.estoque <= 0}
                onClick={async (e) => {
                    const button = e.currentTarget;

                    button.disabled = true;
                    const res = await getCartJwtCC({
                        cart: [
                            {
                                id: crypto.randomUUID(),
                                productId: product.id,
                                quantity: Number(
                                    document.querySelector<HTMLInputElement>(
                                        '#quantity',
                                    )!.value,
                                ),
                            },
                        ],
                    });
                    if (res.success) {
                        router.push(
                            `/finalizarpagamento?cart=${res.data?.token}`,
                        );
                    }
                    button.disabled = false;
                }}
            >
                Comprar agora
            </button>

            <button
                type='button'
                className='simple_button flex_container'
                disabled={product.estoque <= 0}
                onClick={addToCart}
            >
                <img
                    src={'/images/icons/add-to-cart.png'}
                    width={22}
                    height={22}
                    alt=''
                    style={{ filter: 'invert(100%)' }}
                />
                Adicionar ao carrinho
            </button>
            </div>

            <p className={styles.buy_hint}>
                &ldquo;Comprar agora&rdquo; vai direto para o pagamento só com
                este produto. &ldquo;Adicionar ao carrinho&rdquo; guarda para
                comprar junto com outros.
            </p>
        </div>
    );
}
