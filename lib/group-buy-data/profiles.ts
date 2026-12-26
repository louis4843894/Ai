import { updateProfile, type User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { requireDb } from "./firestore";

/** Saves the display name to the signed-in account and to its private profile. */
export async function saveUserProfile(user: User, displayName: string, email: string): Promise<void> {
  const profileRef = doc(requireDb(), "users", user.uid);
  const snapshot = await getDoc(profileRef);
  await updateProfile(user, { displayName });
  await setDoc(profileRef, {
    uid: user.uid,
    displayName,
    email,
    ...(snapshot.exists() ? {} : { createdAt: serverTimestamp() }),
    updatedAt: serverTimestamp(),
  }, { merge: true });
}
