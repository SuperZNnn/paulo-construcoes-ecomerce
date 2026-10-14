'use client';

import QuantitySelector from '@/components/QuantitySelector';
import styles from './productpage.module.css';
import { Products } from '@/generated/prisma/client';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { addProductToCart, verifyQuant } from '@/actions/commerce';

export default function CheckoutActions({ product }: { product: Products }) {
    const { addToast } = useToasts();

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

            console.log(response);

            addToast({ text: 'Erro ao adicionar ao carrinho!', type: 'err' });
            return;
        } else if (response.success) {
            addToast({ text: 'Item adicionado ao carrinho!', type: 'success' });
        }
    };

    return (
        <div className={`${styles.payment} flex_container between`}>
            <div className='flex_container column clear' style={{ gap: '1vn' }}>
                <label style={{ height: '2vh', fontSize: '.7rem' }}>
                    Qnt.:
                </label>
                <QuantitySelector stock={product.estoque} />
            </div>

            <button
                className='simple_button'
                style={{
                    position: 'relative',
                    top: '1vh',
                }}
            >
                Comprar
            </button>

            <button
                className='simple_button flex_container'
                style={{
                    position: 'relative',
                    top: '1vh',
                }}
                onClick={addToCart}
            >
                <img
                    src={'/images/icons/add-to-cart.png'}
                    width={24}
                    height={24}
                    alt='Adicionar ao carrinho'
                    title='Adicionar ao carrinho'
                    style={{
                        filter: 'invert(100%)',
                        position: 'relative',
                    }}
                />
            </button>
        </div>
    );
}
