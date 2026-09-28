export function formatCurrencyWithLeadingZero(value: number | string): string {
    const num = Number(value) || 0;

    const formatted = new Intl.NumberFormat('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(num);

    const [integer, decimal] = formatted.split(',');
    return `R$ ${integer.padStart(2, '0')},${decimal}`;
}
