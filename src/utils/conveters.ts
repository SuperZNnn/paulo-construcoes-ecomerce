import crypto from 'crypto';

export function formatCurrencyWithLeadingZero(value: number | string): string {
    const num = Number(value) || 0;

    const formatted = new Intl.NumberFormat('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(num);

    const [integer, decimal] = formatted.split(',');
    return `R$ ${integer.padStart(2, '0')},${decimal}`;
}

export function gerarStringUrlFriendly(length: number) {
    const chars =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let result = '';
    const bytesAleatorios = crypto.randomBytes(length);

    for (let i = 0; i < length; i++) {
        result += chars[bytesAleatorios[i] % chars.length];
    }

    return result;
}
