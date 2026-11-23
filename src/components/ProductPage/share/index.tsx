'use client';

import { copyToClipboard } from '@/utils/clipboard';
import styles from './share.module.css';
import { usePathname, useSearchParams } from 'next/navigation';

const typeMap = {
    copy: {
        backgroundColor: 'var(--black)',
        image: '/images/icons/chain.png',
        alt: 'Copiar Link',
        label: 'Copiar link',
        wh: null,
    },
    whatsapp: {
        backgroundColor: '#25D366',
        image: '/images/icons/whatsapp.png',
        alt: 'Compartilhar no whatsapp',
        label: 'Enviar no WhatsApp',
        wh: 32,
    },
};

type ShareData = {
    name: string;
};

export default function ShareButton({
    type,
    data,
}: {
    type: 'copy' | 'whatsapp';
    data?: ShareData;
}) {
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const queryString = searchParams.toString();
    const currentPathWithQuery = queryString
        ? `${pathname}?${queryString}${pathname === '/finalizarpagamento' ? '&shared=1' : ''}`
        : pathname;

    const targetUrl = `${process.env.NEXT_PUBLIC_APP_URL || ''}${currentPathWithQuery}`;

    const whatsappMessage = encodeURIComponent(
        `${data?.name ? `${data.name}\n` : ''}${targetUrl}`,
    );
    const whatsappShareUrl = `https://api.whatsapp.com/send/?text=${whatsappMessage}`;

    const handleClick = async (e: React.MouseEvent) => {
        if (type === 'copy') {
            e.preventDefault();
            await copyToClipboard(targetUrl);
        }
    };

    return (
        <a
            href={type === 'whatsapp' ? whatsappShareUrl : '#'}
            target={type === 'whatsapp' ? '_blank' : '_self'}
            rel={type === 'whatsapp' ? 'noopener noreferrer' : undefined}
            onClick={handleClick}
            className={styles.button}
            title={typeMap[type].alt}
        >
            <span
                className={styles.icon}
                style={{ backgroundColor: typeMap[type].backgroundColor }}
            >
                <img
                    src={typeMap[type].image}
                    width={typeMap[type].wh ? 22 : 16}
                    height={typeMap[type].wh ? 22 : 16}
                    alt=''
                    style={{
                        filter: type === 'copy' ? 'invert(100%)' : 'none',
                    }}
                />
            </span>
            {typeMap[type].label}
        </a>
    );
}
