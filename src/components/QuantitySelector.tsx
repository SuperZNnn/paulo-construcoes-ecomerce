'use client';

import { useState, ChangeEvent } from 'react';

import {
    allowsFraction,
    MIN_FRACTION_QTY,
    QTY_DECIMALS,
    Unidade,
    unitShort,
} from '@/utils/units';

interface QuantitySelectorProps {
    stock: number;
    unit?: Unidade;
}

/** Corta (não arredonda) para 3 casas: 20,0879 kg em estoque -> 20,087. */
function floorQty(q: number) {
    const f = 10 ** QTY_DECIMALS;
    return Math.floor(q * f + 1e-9) / f;
}

export default function QuantitySelector({
    stock,
    unit = 'UN',
}: QuantitySelectorProps) {
    // Kg e metro aceitam quebrado (0,1 / 2,4); unidade só inteiro.
    const fraction = allowsFraction(unit);

    const min = fraction ? MIN_FRACTION_QTY : 1;
    const max = fraction
        ? Math.max(floorQty(stock), MIN_FRACTION_QTY)
        : Math.max(Math.floor(stock), 1);

    const [quantity, setQuantity] = useState<number | string>(() =>
        Math.min(1, max),
    );

    const validateAndAdjust = (val: number | string) => {
        const num =
            typeof val === 'number'
                ? val
                : fraction
                  ? parseFloat(val.replace(',', '.'))
                  : parseInt(val, 10);

        if (isNaN(num) || num < min) {
            setQuantity(fraction ? Math.min(1, max) : min);
        } else if (num > max) {
            setQuantity(max);
        } else {
            setQuantity(fraction ? floorQty(num) : Math.trunc(num));
        }
    };

    // Só corrige ao sair do campo (blur), para permitir apagar e digitar outro valor.
    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        setQuantity(e.target.value);
    };

    const handleBlur = () => {
        validateAndAdjust(quantity);
    };

    const input = (
        <input
            id='quantity'
            type='number'
            inputMode={fraction ? 'decimal' : 'numeric'}
            step={fraction ? 'any' : 1}
            value={quantity}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={(e) => {
                // Unidade: bloqueia digitar vírgula/ponto.
                if (!fraction && (e.key === ',' || e.key === '.'))
                    e.preventDefault();
            }}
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

    // Unidade: só o campo. Quilo/metro: mostra "kg"/"m" ao lado.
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
