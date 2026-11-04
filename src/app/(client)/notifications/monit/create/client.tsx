'use client';

import { ScheduleAdminNotification } from '@/actions/notifications';
import { useToasts } from '@/hooks/useToasts/useToasts';
import { urlBase64ToUint8Array } from '@/utils/conveters';
import { useState } from 'react';
import styles from './monit.module.css';

function BellIcon() {
    return (
        <svg
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
        >
            <path d='M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9' />
            <path d='M10.3 21a1.94 1.94 0 0 0 3.4 0' />
        </svg>
    );
}

function CheckIcon() {
    return (
        <svg
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2.5'
            strokeLinecap='round'
            strokeLinejoin='round'
        >
            <path d='M20 6 9 17l-5-5' />
        </svg>
    );
}

export default function MonitNotificationClient({
    holderId,
}: {
    holderId: string;
}) {
    const { addToast, setDone } = useToasts();

    const [value, setValue] = useState('');
    const [error, setError] = useState<string>();
    const [loading, setLoading] = useState(false);
    const [done, setDoneState] = useState(false);

    const handleSubscribe = async () => {
        const otp = value.replace(/\D/g, '');
        if (otp.length !== 6) {
            setError('Insira os 6 dígitos');
            return;
        }

        const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (
            !vapidPublicKey ||
            !('serviceWorker' in navigator) ||
            !('PushManager' in window)
        ) {
            addToast({
                text: 'Este navegador não suporta notificações',
                type: 'err',
            });
            return;
        }

        setLoading(true);
        const toast = addToast({ text: 'Ativando...', type: 'loading' });

        try {
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') {
                addToast({ text: 'Permissão negada!', type: 'err' });
                return;
            }

            const registration =
                await navigator.serviceWorker.register('/sw.js');
            await navigator.serviceWorker.ready;

            let subscription = await registration.pushManager.getSubscription();
            if (subscription) await subscription.unsubscribe();

            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
            });

            const res = await ScheduleAdminNotification({
                subscription: subscription.toJSON(),
                otp,
                holderId,
            });

            if (res.success) {
                addToast({ text: 'Notificações ativadas!', type: 'success' });
                setDoneState(true);
            } else if (res.status === 429) {
                addToast({
                    text: 'Muitas tentativas! Tente mais tarde',
                    type: 'err',
                });
            } else if ([400, 401, 404].includes(res.status)) {
                setError('Código inválido ou link expirado');
            } else {
                addToast({
                    text: 'Erro interno! Tente novamente',
                    type: 'err',
                });
            }
        } catch (err) {
            console.log(err);
            addToast({ text: 'Erro ao ativar notificações', type: 'err' });
        } finally {
            setLoading(false);
            setDone(toast!);
        }
    };

    return (
        <section className={`${styles.wrapper} flex_container`}>
            <div
                className={`${styles.card} ${done ? styles.done : ''} anim_fadeIn`}
            >
                <header className='flex_container column'>
                    <div className={`${styles.icon} flex_container`}>
                        {done ? <CheckIcon /> : <BellIcon />}
                    </div>
                    <h1>
                        {done ? 'Tudo pronto!' : 'Notificações de pedidos'}
                    </h1>
                    <p>
                        {done
                            ? 'Este dispositivo agora recebe um aviso a cada novo pedido.'
                            : 'Ative para receber neste dispositivo um aviso a cada novo pedido da loja.'}
                    </p>
                </header>

                {done ? (
                    <div className={`${styles.body} flex_container column`}>
                        <p className={styles.hint}>
                            Você já pode fechar esta página.
                        </p>
                    </div>
                ) : (
                    <form
                        className={`${styles.body} flex_container column`}
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleSubscribe();
                        }}
                    >
                        <label htmlFor='otp' className={styles.label}>
                            Código 2FA
                            {error && <span>{error}</span>}
                        </label>
                        <input
                            id='otp'
                            className={`${styles.otp} ${error ? styles.invalid : ''}`}
                            inputMode='numeric'
                            autoComplete='one-time-code'
                            placeholder='000 000'
                            value={value}
                            disabled={loading}
                            onChange={(e) => {
                                setError(undefined);
                                const digits = e.target.value
                                    .replace(/\D/g, '')
                                    .slice(0, 6);
                                setValue(
                                    digits.replace(/(\d{3})(\d+)/, '$1 $2'),
                                );
                            }}
                        />

                        <button
                            className={`${styles.button} flex_container`}
                            disabled={loading}
                        >
                            {loading && <span className={styles.spinner} />}
                            {loading ? 'Ativando...' : 'Ativar notificações'}
                        </button>

                        <p className={styles.hint}>
                            Ao clicar, o navegador vai pedir permissão para
                            enviar notificações. Clique em &quot;Permitir&quot;.
                        </p>
                    </form>
                )}
            </div>
        </section>
    );
}
