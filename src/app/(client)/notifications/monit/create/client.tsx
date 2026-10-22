'use client'

import { ScheduleAdminNotification } from "@/actions/notifications"
import { useToasts } from "@/hooks/useToasts/useToasts"
import { urlBase64ToUint8Array } from "@/utils/conveters"
import { useRef } from "react"

export default function MonitNotificationClient ({ holderId }: { holderId: string }) {
    const { addToast, setDone } = useToasts()

    const inputRef = useRef<HTMLInputElement>(null)

    const handleSubscribe = async () => {
        if (!inputRef.current) return

        try {
            const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
            if (!vapidPublicKey) return

            const permission = await Notification.requestPermission()
            if (permission !== 'granted') {
                addToast({ text: 'Permissão Negada!', type: 'err' })
                return
            }

            const registration = 
                await navigator.serviceWorker.register('/sw.js');
            await navigator.serviceWorker.ready

            let subscription = await registration.pushManager.getSubscription()
            if (subscription) {
                await subscription.unsubscribe()
            }

            const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey)

            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey
            })

            const res = await ScheduleAdminNotification({
                subscription: subscription.toJSON(),
                otp: inputRef.current.value,
                holderId
            })
            console.log(res)
        }
        catch (err) {
            console.log(err)
        }
    }

    return (
        <>
            <button onClick={handleSubscribe}>Ativar Notificações</button>
            <input ref={inputRef}/>
        </>
    )
}