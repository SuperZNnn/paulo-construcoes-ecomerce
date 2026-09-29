export function isValidCpf(value: string): boolean {
    const cpf = value.replace(/\D/g, '');

    // CPF precisa ter 11 dígitos
    if (cpf.length !== 11) {
        return false;
    }

    // Rejeita CPFs com todos os dígitos iguais
    if (/^(\d)\1{10}$/.test(cpf)) {
        return false;
    }

    const digits = cpf.split('').map(Number);

    // Primeiro dígito verificador
    let sum = 0;

    for (let i = 0; i < 9; i++) {
        sum += digits[i] * (10 - i);
    }

    let remainder = sum % 11;
    const firstDigit = remainder < 2 ? 0 : 11 - remainder;

    if (digits[9] !== firstDigit) {
        return false;
    }

    // Segundo dígito verificador
    sum = 0;

    for (let i = 0; i < 10; i++) {
        sum += digits[i] * (11 - i);
    }

    remainder = sum % 11;
    const secondDigit = remainder < 2 ? 0 : 11 - remainder;

    return digits[10] === secondDigit;
}
