
// @ts-ignore
import { initializeApp, getApp, getApps } from "firebase/app";
// @ts-ignore
import { getFirestore, initializeFirestore, setLogLevel } from "firebase/firestore";
// @ts-ignore
import { getStorage } from "firebase/storage";

setLogLevel('error');

const env = (import.meta as any).env || {};
const inventoryConfig = {
  apiKey: env.VITE_INVENTORY_API_KEY || env.VITE_FIREBASE_DATA_API_KEY || "AIzaSyAvPJezfCpQnGIgSXMUL_MuJskJKjTWBtE",
  authDomain: env.VITE_INVENTORY_AUTH_DOMAIN || env.VITE_FIREBASE_DATA_AUTH_DOMAIN || "radiology-inventory.appspot.com",
  projectId: env.VITE_INVENTORY_PROJECT_ID || env.VITE_FIREBASE_DATA_PROJECT_ID || "radiology-inventory",
  storageBucket: env.VITE_INVENTORY_STORAGE_BUCKET || env.VITE_FIREBASE_DATA_STORAGE_BUCKET || "radiology-inventory.appspot.com",
  messagingSenderId: env.VITE_INVENTORY_MESSAGING_SENDER_ID || env.VITE_FIREBASE_DATA_MESSAGING_SENDER_ID || "62836498953",
  appId: env.VITE_INVENTORY_APP_ID || env.VITE_FIREBASE_DATA_APP_ID || "1:62836498953:web:85899db40356c26cb30ed8",
};

// Initialize a secondary app instance for Inventory to avoid conflict with the main app
let inventoryApp;
try {
    // Check if named app already exists
    inventoryApp = getApp("inventoryApp");
} catch (e) {
    // Initialize if not exists
    inventoryApp = initializeApp(inventoryConfig, "inventoryApp");
}

let firestoreDb;
try {
    firestoreDb = initializeFirestore(inventoryApp, {
        experimentalAutoDetectLongPolling: true
    });
} catch (e) {
    firestoreDb = getFirestore(inventoryApp);
}
export const inventoryDb = firestoreDb;
export const inventoryStorage = getStorage(inventoryApp);
