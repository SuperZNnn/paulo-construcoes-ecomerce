'use client';

import { useState, useEffect, ChangeEvent } from 'react';

interface QuantitySelectorProps {
    stock: number;
}

export default function QuantitySelector({ stock }: QuantitySelectorProps) {
    const min = 1;
    const max = Math.max(stock, 1);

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

    return (
        <input
            id='quantity'
            type='number'
            value={quantity}
            onChange={handleChange}
            onBlur={handleBlur}
            min={min}
            max={max}
            disabled={stock <= 0}
        />
    );
}
