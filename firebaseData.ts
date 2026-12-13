// Import the functions you need from the SDKs you need
import { initializeApp, getApp, getApps } from "firebase/app";
import { getFirestore, initializeFirestore, setLogLevel } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";

setLogLevel('error');

// Your web app's Firebase configuration
const env = (import.meta as any).env || {};
export const firebaseConfig = {
  apiKey: env.VITE_INVENTORY_API_KEY || env.VITE_FIREBASE_DATA_API_KEY || "AIzaSyAvPJezfCpQnGIgSXMUL_MuJskJKjTWBtE",
  authDomain: env.VITE_INVENTORY_AUTH_DOMAIN || env.VITE_FIREBASE_DATA_AUTH_DOMAIN || "radiology-inventory.appspot.com",
  projectId: env.VITE_INVENTORY_PROJECT_ID || env.VITE_FIREBASE_DATA_PROJECT_ID || "radiology-inventory",
  storageBucket: env.VITE_INVENTORY_STORAGE_BUCKET || env.VITE_FIREBASE_DATA_STORAGE_BUCKET || "radiology-inventory.appspot.com",
  messagingSenderId: env.VITE_INVENTORY_MESSAGING_SENDER_ID || env.VITE_FIREBASE_DATA_MESSAGING_SENDER_ID || "62836498953",
  appId: env.VITE_INVENTORY_APP_ID || env.VITE_FIREBASE_DATA_APP_ID || "1:62836498953:web:85899db40356c26cb30ed8"
};

// Initialize Firebase
const appName = "departDataApp";
let app;

try {
  app = getApp(appName);
} catch (e) {
  app = initializeApp(firebaseConfig, appName);
}

// Export services for Certificates, Licenses, Devices, FMS, Rooms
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
storage.maxUploadRetryTime = 10000; // 10 seconds timeout
export const auth = getAuth(app);
