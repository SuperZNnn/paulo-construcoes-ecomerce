'use client';

import { useState, useEffect, ChangeEvent } from 'react';

import { Unidade, unitShort } from '@/utils/units';

interface QuantitySelectorProps {
    stock: number;
    unit?: Unidade;
}

export default function QuantitySelector({
    stock,
    unit = 'UN',
}: QuantitySelectorProps) {
    const min = 1;
    // Estoque em kg/m pode vir fracionado (20,087); a quantidade é inteira.
    const max = Math.max(Math.floor(stock), 1);

    const [quantity, setQuantity] = useState<number | string>(1);

    useEffect(() => {
        const handler = setTimeout(() => {
            validateAndAdjust(quantity);
        }, 50);

        return () => clearTimeout(handler);
    }, [quantity, stock]);

    const validateAndAdjust = (val: number | string) => {
        const num = typeof val === 'string' ? parseInt(val, 10) : val;

        if (isNaN(num) || num < min) {
            setQuantity(min);
        } else if (num > max) {
            setQuantity(max);
        } else {
            setQuantity(num);
        }
    };

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setQuantity(val);
    };

    const handleBlur = () => {
        validateAndAdjust(quantity);
    };

    const input = (
        <input
            id='quantity'
            type='number'
            value={quantity}
            onChange={handleChange}
            onBlur={handleBlur}
            min={min}
            max={max}
            disabled={stock <= 0}
            aria-label={
                unit === 'KG'
                    ? 'Quantidade em quilos'
                    : unit === 'MT'
                      ? 'Quantidade em metros'
                      : 'Quantidade'
            }
        />
    );

    // Unidade: fica como sempre foi. Quilo/metro: mostra "kg"/"m" ao lado.
    if (unit === 'UN') return input;

    return (
        <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}
        >
            {input}
            <span style={{ fontSize: '.85rem' }}>{unitShort(unit)}</span>
        </span>
    );
}
