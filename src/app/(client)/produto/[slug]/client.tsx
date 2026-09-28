'use client';

import QuantitySelector from '@/components/QuantitySelector';
import styles from './productpage.module.css';
import { Products } from '@/generated/prisma/client';
import { useToasts } from '@/hooks/useToasts/useToasts';

export default function CheckoutActions({ product }: { product: Products }) {
    const { addToast } = useToasts()
    
    const addToCart = async () => {
        addToast({ text: 'Produto adicionado ao carrinho', type: 'success' })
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
                className='simple_button'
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
                        top: '-.5vh',
                    }}
                />
            </button>
        </div>
    );
}
