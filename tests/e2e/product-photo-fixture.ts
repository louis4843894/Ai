import { randomUUID } from "node:crypto";
import { initializeApp, deleteApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { collection, connectFirestoreEmulator, doc, getDocs, getFirestore, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { testPassword } from "./organizer-fixture";

export const fixtureImageUrl = "https://images.example.test/group-buy-fixture.png";

export async function attachExistingPhoto(email: string, groupId: string, productName: string) {
  if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" || process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" || !email.endsWith("@example.test")) {
    throw new Error("A synthetic organizer and the local Firebase Emulators are required for the photo fixture.");
  }
  const projectId = "demo-group-buy";
  const app = initializeApp({ projectId, apiKey: "playwright-emulator-key", authDomain: "localhost" }, `product-photo-${randomUUID()}`);
  try {
    const auth = getAuth(app);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    const database = getFirestore(app, "group-buy");
    connectFirestoreEmulator(database, "127.0.0.1", 8080);
    await signInWithEmailAndPassword(auth, email, testPassword);
    const group = doc(database, "groups", groupId);
    const products = await getDocs(query(collection(group, "products"), where("name", "==", productName)));
    if (products.size !== 1) throw new Error("Expected one test product for the photo fixture.");
    const write = writeBatch(database);
    write.update(group, { updatedAt: serverTimestamp() });
    write.update(products.docs[0].ref, { imageUrl: fixtureImageUrl, updatedAt: serverTimestamp() });
    await write.commit();
  } finally {
    await deleteApp(app);
  }
}
