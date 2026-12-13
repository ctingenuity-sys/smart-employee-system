
// @ts-ignore
import { initializeApp, getApp, getApps } from "firebase/app";
// @ts-ignore
import { getAuth } from "firebase/auth";
// @ts-ignore
import { getFirestore, initializeFirestore, setLogLevel } from "firebase/firestore";
// @ts-ignore
import { getStorage } from "firebase/storage";

// Suppress benign connection retry warning logs
setLogLevel('error');

const env = (import.meta as any).env || {};
export const firebaseConfig = {
    apiKey: env.VITE_FIREBASE_API_KEY || "AIzaSyDSHlCxPQqbiAQS03SuFhW8xzSCuSf_aKA",
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "radiology-schedule-1ffba.firebaseapp.com",
    projectId: env.VITE_FIREBASE_PROJECT_ID || "radiology-schedule-1ffba",
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "radiology-schedule-1ffba.firebasestorage.app",
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || "795761727835",
    appId: env.VITE_FIREBASE_APP_ID || "1:795761727835:web:a7590200ee4cf6bb33227e"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);

// Use auto-detect long polling for optimal connection resilience across all networks & iframes
let firestoreDb;
try {
    firestoreDb = initializeFirestore(app, {
        experimentalAutoDetectLongPolling: true
    });
} catch (e) {
    firestoreDb = getFirestore(app);
}
export const db = firestoreDb;

export const storage = getStorage(app);
