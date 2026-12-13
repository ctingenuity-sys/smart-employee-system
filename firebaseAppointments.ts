// @ts-ignore
import { initializeApp, getApp, getApps } from "firebase/app";
// @ts-ignore
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, setLogLevel } from "firebase/firestore";

setLogLevel('error');

const env = (import.meta as any).env || {};
const appointmentsConfig = {
  apiKey: env.VITE_FIREBASE_APPOINTMENTS_API_KEY || "AIzaSyDwJ1DSNOP1juagArkLRNo2deOrHJPe9IE",
  authDomain: env.VITE_FIREBASE_APPOINTMENTS_AUTH_DOMAIN || "appointment-72d56.firebaseapp.com",
  projectId: env.VITE_FIREBASE_APPOINTMENTS_PROJECT_ID || "appointment-72d56",
  storageBucket: env.VITE_FIREBASE_APPOINTMENTS_STORAGE_BUCKET || "appointment-72d56.firebasestorage.app",
  messagingSenderId: env.VITE_FIREBASE_APPOINTMENTS_MESSAGING_SENDER_ID || "341667253074",
  appId: env.VITE_FIREBASE_APPOINTMENTS_APP_ID || "1:341667253074:web:0ce28f191a78303a48888b"
};

// Initialize a secondary app instance for Appointments to avoid conflict with the main app
let appointmentsApp;
try {
    // Check if named app already exists
    appointmentsApp = getApp("appointmentsApp");
} catch (e) {
    // Initialize if not exists
    appointmentsApp = initializeApp(appointmentsConfig, "appointmentsApp");
}

// Initialize Firestore with persistent cache settings
let dbInstance;
try {
    dbInstance = initializeFirestore(appointmentsApp, {
        localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager()
        }),
        experimentalAutoDetectLongPolling: true
    });
} catch (e) {
    dbInstance = getFirestore(appointmentsApp);
}
export const appointmentsDb = dbInstance;
