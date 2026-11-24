'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'nextjs-toploader/app';
import ModalContainer from '@/components/ModalContainer/ModalContainer';
import styles from './codesearch.module.css';

/** Mesmo formato aceito pela página do produto (utils/security.ts). */
const PRODUCT_ID = /^[\w-]{1,64}$/;

/**
 * Converte o texto lido/digitado no código do produto.
 * Aceita o código de barras puro ou um QR Code com o link da loja
 * (ex.: https://.../produto/7891234567890).
 */
function toProductCode(raw: string): string | null {
    const text = raw.trim();
    if (!text) return null;

    try {
        const url = new URL(text);
        const match = url.pathname.match(/\/produto\/([^/]+)/);
        if (match) {
            const code = decodeURIComponent(match[1]);
            return PRODUCT_ID.test(code) ? code : null;
        }
    } catch {
        // Não é um link: segue como código.
    }

    const code = text.replace(/\s+/g, '');
    return PRODUCT_ID.test(code) ? code : null;
}

/**
 * Celular/tablet (ou tela pequena): mostra sempre a opção de ler com a
 * câmera. Se a câmera não puder ser usada, o cliente vê o motivo.
 */
function isMobileDevice() {
    if (typeof window === 'undefined') return false;
    return (
        window.matchMedia('(pointer: coarse)').matches ||
        window.matchMedia('(max-width: 720px)').matches ||
        navigator.maxTouchPoints > 0
    );
}

export default function CodeSearch({ className }: { className?: string }) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <button
                type='button'
                className={`flex_container ${className ?? ''}`}
                onClick={() => setOpen(true)}
                aria-label='Pesquisar produto pelo código de barras'
                title='Pesquisar produto pelo código de barras'
            >
                <img
                    src='/images/icons/search.png'
                    alt=''
                    width={18}
                    height={18}
                />
                <span>Código de barras</span>
            </button>

            {open && <CodeSearchModal onClose={() => setOpen(false)} />}
        </>
    );
}

function CodeSearchModal({ onClose }: { onClose: () => void }) {
    const router = useRouter();
    const [code, setCode] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [scanning, setScanning] = useState(false);
    const [camera, setCamera] = useState(false);

    // Decidido no navegador (no servidor não dá para saber o aparelho).
    // No celular aparece sempre; no PC, só se houver alguma câmera.
    useEffect(() => {
        if (isMobileDevice()) return setCamera(true);

        let active = true;
        navigator.mediaDevices
            ?.enumerateDevices?.()
            .then((devices) => {
                if (active && devices.some((d) => d.kind === 'videoinput'))
                    setCamera(true);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    const go = (raw: string, close: (cb?: () => void) => void) => {
        const productCode = toProductCode(raw);
        if (!productCode) {
            setError('Código inválido. Confira e tente novamente.');
            return false;
        }

        close(() => router.push(`/produto/${encodeURIComponent(productCode)}`));
        return true;
    };

    return (
        <ModalContainer isFlex setShow={onClose}>
            {(handleClose, runAnim, forceClose) => (
                <article
                    className={`${styles.modal} ${runAnim ? 'anim_upOut' : 'anim_upIn'}`}
                >
                    <header className='flex_container between'>
                        <img
                            src='/images/logo.png'
                            width={48}
                            height={48}
                            alt='Logo da loja Paulo Construções'
                        />
                        <h2>BUSCAR POR CÓDIGO</h2>
                    </header>

                    <div className={styles.body}>
                        {scanning ? (
                            <Scanner
                                onResult={(text) => {
                                    if (!go(text, forceClose)) setScanning(false);
                                }}
                                onError={(message) => {
                                    setError(message);
                                    setScanning(false);
                                }}
                                onCancel={() => setScanning(false)}
                            />
                        ) : (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    go(code, forceClose);
                                }}
                            >
                                <div className='input_group _100'>
                                    <label htmlFor='code-search'>
                                        Código de barras do produto{' '}
                                        {error && <span>{error}</span>}
                                    </label>
                                    <input
                                        id='code-search'
                                        type='text'
                                        inputMode='numeric'
                                        autoComplete='off'
                                        autoFocus={!camera}
                                        placeholder='Ex: 7891234567890'
                                        value={code}
                                        onChange={(e) => {
                                            setCode(e.target.value);
                                            setError(null);
                                        }}
                                    />
                                </div>

                                <div className={`${styles.buttons} flex_container`}>
                                    <button
                                        type='submit'
                                        className='simple_button'
                                    >
                                        Buscar
                                    </button>
                                    <button
                                        type='button'
                                        className='simple_button'
                                        onClick={() => handleClose()}
                                    >
                                        Cancelar
                                    </button>
                                </div>

                                {camera && (
                                    <>
                                        <p className={styles.or}>ou</p>
                                        <button
                                            type='button'
                                            className={`simple_button ${styles.camera_button}`}
                                            onClick={() => {
                                                setError(null);
                                                setScanning(true);
                                            }}
                                        >
                                            Ler código com a câmera
                                        </button>
                                    </>
                                )}
                            </form>
                        )}
                    </div>
                </article>
            )}
        </ModalContainer>
    );
}

/** Formatos lidos: códigos de barras de produto e QR Code. */
const NATIVE_FORMATS = [
    'ean_13',
    'ean_8',
    'upc_a',
    'upc_e',
    'code_128',
    'code_39',
    'itf',
    'qr_code',
];

type NativeDetector = {
    detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
};

function Scanner({
    onResult,
    onError,
    onCancel,
}: {
    onResult: (text: string) => void;
    onError: (message: string) => void;
    onCancel: () => void;
}) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
    const [deviceId, setDeviceId] = useState<string>();
    // Refs para os callbacks não reiniciarem a câmera a cada render.
    const onResultRef = useRef(onResult);
    const onErrorRef = useRef(onError);
    useEffect(() => {
        onResultRef.current = onResult;
        onErrorRef.current = onError;
    });

    useEffect(() => {
        let stopped = false;
        let stream: MediaStream | null = null;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let zxingControls: { stop: () => void } | null = null;

        const stopAll = () => {
            stopped = true;
            clearTimeout(timer);
            zxingControls?.stop();
            stream?.getTracks().forEach((t) => t.stop());
        };

        const found = (text: string) => {
            if (stopped) return;
            stopAll();
            onResultRef.current(text);
        };

        const fail = (err: unknown) => {
            if (stopped) return;
            stopAll();
            const name = (err as { name?: string })?.name;
            onErrorRef.current(
                name === 'NotAllowedError'
                    ? 'Permita o acesso à câmera para ler o código.'
                    : 'Não foi possível abrir a câmera. Digite o código.',
            );
        };

        const start = async () => {
            const video = videoRef.current;
            if (!video) return;

            // O navegador só libera a câmera em HTTPS.
            if (!navigator.mediaDevices?.getUserMedia) {
                stopAll();
                onErrorRef.current(
                    window.isSecureContext
                        ? 'Seu navegador não permite usar a câmera. Digite o código.'
                        : 'A câmera só funciona em conexão segura (https). Digite o código.',
                );
                return;
            }

            const constraints: MediaStreamConstraints = {
                video: deviceId
                    ? { deviceId: { exact: deviceId } }
                    : { facingMode: { ideal: 'environment' } },
                audio: false,
            };

            // Com a permissão dada, os nomes das câmeras aparecem.
            const listCameras = async () => {
                try {
                    const devices =
                        await navigator.mediaDevices.enumerateDevices();
                    if (!stopped)
                        setCameras(
                            devices.filter((d) => d.kind === 'videoinput'),
                        );
                } catch {
                    // Sem a lista, fica só a câmera padrão.
                }
            };

            // 1) Leitor nativo do navegador (Chrome no Android): mais rápido
            //    e sem baixar nada.
            const Native = (window as any).BarcodeDetector;
            if (Native) {
                try {
                    const supported: string[] =
                        (await Native.getSupportedFormats?.()) ?? NATIVE_FORMATS;
                    const formats = NATIVE_FORMATS.filter((f) =>
                        supported.includes(f),
                    );

                    if (formats.length > 0) {
                        const detector: NativeDetector = new Native({ formats });

                        stream = await navigator.mediaDevices.getUserMedia(
                            constraints,
                        );
                        if (stopped) return stopAll();

                        video.srcObject = stream;
                        await video.play();
                        listCameras();

                        const tick = async () => {
                            if (stopped) return;
                            try {
                                const codes = await detector.detect(video);
                                if (codes[0]?.rawValue)
                                    return found(codes[0].rawValue);
                            } catch {
                                // Frame ainda não pronto: tenta de novo.
                            }
                            timer = setTimeout(tick, 250);
                        };
                        tick();
                        return;
                    }
                } catch (err) {
                    return fail(err);
                }
            }

            // 2) iPhone e navegadores sem leitor nativo: biblioteca ZXing,
            //    baixada só agora (não pesa no carregamento do site).
            try {
                const { BrowserMultiFormatReader } = await import(
                    '@zxing/browser'
                );
                if (stopped) return;

                const reader = new BrowserMultiFormatReader();
                zxingControls = await reader.decodeFromConstraints(
                    constraints,
                    video,
                    (result) => {
                        if (result) found(result.getText());
                    },
                );
                if (stopped) zxingControls.stop();
                else listCameras();
            } catch (err) {
                fail(err);
            }
        };

        start();

        return stopAll;
    }, [deviceId]);

    return (
        <div className={`${styles.scanner} flex_container column`}>
            <div className={styles.video_box}>
                <video ref={videoRef} muted playsInline autoPlay />
                <div className={styles.aim} />
            </div>

            <p className={styles.hint}>
                Aponte a câmera para o código de barras ou QR Code do produto.
            </p>

            {cameras.length > 1 && (
                <select
                    className='simple_input'
                    style={{ width: '100%' }}
                    value={deviceId ?? ''}
                    onChange={(e) => setDeviceId(e.target.value || undefined)}
                    aria-label='Câmera'
                >
                    <option value=''>Câmera padrão</option>
                    {cameras.map((c, i) => (
                        <option key={c.deviceId || i} value={c.deviceId}>
                            {c.label || `Câmera ${i + 1}`}
                        </option>
                    ))}
                </select>
            )}

            <button
                type='button'
                className={`simple_button ${styles.camera_button}`}
                onClick={onCancel}
            >
                Digitar o código
            </button>
        </div>
    );
}
