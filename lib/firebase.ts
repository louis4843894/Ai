import { initializeApp, getApps } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, setLogLevel } from "firebase/firestore";
import { connectStorageEmulator, getStorage } from "firebase/storage";

const useEmulators = process.env.NEXT_PUBLIC_GROUP_BUY_EMULATOR === "1";

// Browser SDK warning logs may include request document paths containing bearer IDs.
// Keep SDK errors and application exception handling active; emulator diagnostics remain available.
if (!useEmulators) setLogLevel("error");

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "ai-deta-464d4",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.appId &&
  firebaseConfig.projectId === (useEmulators ? "demo-group-buy" : "ai-deta-464d4"),
);

const existingApp = getApps()[0];
const app = isFirebaseConfigured
  ? existingApp ?? initializeApp(firebaseConfig)
  : null;

export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app, "group-buy") : null;
export const storage = app ? getStorage(app) : null;

if (useEmulators && !existingApp && auth && db && storage) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectStorageEmulator(storage, "127.0.0.1", 9199);
}
