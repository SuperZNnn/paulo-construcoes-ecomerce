/**
 * Copia um texto para a área de transferência do usuário.
 * @param text Texto a ser copiado.
 * @returns Promise<boolean> Retorna true se copiado com sucesso, false em caso de erro.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
    if (!navigator?.clipboard) {
        console.warn('API Clipboard não suportada neste ambiente.');
        return fallbackCopyToClipboard(text);
    }

    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (error) {
        console.error('Falha ao copiar texto:', error);
        return fallbackCopyToClipboard(text);
    }
}

/**
 * Fallback para navegadores antigos ou contextos sem suporte ao navigator.clipboard.
 */
function fallbackCopyToClipboard(text: string): boolean {
    try {
        const textArea = document.createElement('textarea');
        textArea.value = text;

        // Evita scroll da tela ao focar a textarea
        textArea.style.top = '0';
        textArea.style.left = '0';
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';

        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        const successful = document.execCommand('copy');
        document.body.removeChild(textArea);
        return successful;
    } catch (err) {
        console.error('Fallback de cópia falhou:', err);
        return false;
    }
}
