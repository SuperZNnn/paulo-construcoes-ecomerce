import { initializeApp } from 'firebase/app';
import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    TwitterAuthProvider,
} from 'firebase/auth';

const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_AUTH_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_AUTH_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_AUTH_STORAGE_BUCKET,
    messagingSenderId:
        process.env.NEXT_PUBLIC_FIREBASE_AUTH_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_AUTH_APP_ID,
    measurementId: process.env.NEXT_PUBLIC_FIREBASE_AUTH_MEASUREMENT_ID,
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

export const googleLogin = async () => {
    const response = await signInWithPopup(auth, googleProvider);
    return response;
};
