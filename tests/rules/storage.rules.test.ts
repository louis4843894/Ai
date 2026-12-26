import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, setDoc, writeBatch, type Firestore } from "firebase/firestore";
import { deleteObject, getDownloadURL, getMetadata, ref, uploadBytes } from "firebase/storage";
import { afterAll, beforeAll, expect, it } from "vitest";

const projectId = "demo-group-buy";
const bucket = `gs://${projectId}.appspot.com`;
const runId = randomUUID();
const owner = `image-owner-${runId}`;
const groupId = `image-group-${runId}`;
const path = `group-images/${groupId}/product-${runId}/${runId}.png`;
const png = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5FuQAAAABJRU5ErkJggg==", "base64"));
let environment: RulesTestEnvironment;
let fixtureApp: FirebaseApp;
let fixtureDb: Firestore;

beforeAll(async () => {
  if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" || process.env.FIREBASE_STORAGE_EMULATOR_HOST !== "127.0.0.1:9199") {
    throw new Error("Run Storage Rules tests with the local Firestore and Storage Emulators.");
  }
  // The CLI already loaded the Firestore Rules. The Storage suite needs the project's named database for its fixtures.
  environment = await initializeTestEnvironment({ projectId, storage: { rules: readFileSync("storage.rules", "utf8") } });
  fixtureApp = initializeApp({ projectId }, `storage-fixture-${runId}`);
  fixtureDb = getFirestore(fixtureApp, "group-buy");
  connectFirestoreEmulator(fixtureDb, "127.0.0.1", 8080, { mockUserToken: "owner" });
});

afterAll(async () => {
  await environment?.cleanup();
  if (fixtureApp) await deleteApp(fixtureApp);
});

it("US-03 AC05/AC06: only the owner can upload and read draft images; published images become read-only", async () => {
  const group = doc(fixtureDb, "groups", groupId);
  const publicGroup = doc(fixtureDb, "publicGroups", groupId);
  await setDoc(group, { ownerUid: owner, status: "draft" });
  const ownerRef = ref(environment.authenticatedContext(owner).storage(bucket), path);
  const otherRef = ref(environment.authenticatedContext(`other-${runId}`).storage(bucket), path);
  const guestRef = ref(environment.unauthenticatedContext().storage(bucket), path);
  const metadata = { contentType: "image/png" };
  try {
    await assertSucceeds(uploadBytes(ownerRef, png, metadata));
    const photoUrl = await assertSucceeds(getDownloadURL(ownerRef));
    expect(new URL(photoUrl).hostname).toBe("127.0.0.1");
    expect(await getMetadata(ownerRef)).toMatchObject({ contentType: "image/png", size: png.length });
    await assertFails(getDownloadURL(otherRef));
    await assertFails(getDownloadURL(guestRef));
    await assertFails(uploadBytes(guestRef, png, metadata));
    await assertFails(uploadBytes(otherRef, png, metadata));
    await assertFails(deleteObject(otherRef));
    await assertFails(uploadBytes(ownerRef, png, { contentType: "text/plain" }));
    await assertFails(uploadBytes(ownerRef, new Uint8Array(0), metadata));
    await assertFails(uploadBytes(ownerRef, new Uint8Array(5 * 1024 * 1024 + 1), metadata));
    expect(await getMetadata(ownerRef)).toMatchObject({ contentType: "image/png", size: png.length });

    const publish = writeBatch(fixtureDb);
    publish.update(group, { status: "open" });
    publish.set(publicGroup, { status: "open" });
    await publish.commit();
    const publicUrl = await assertSucceeds(getDownloadURL(guestRef));
    const download = await fetch(publicUrl);
    expect(download.ok).toBe(true);
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(png);
    await assertFails(uploadBytes(ownerRef, png, metadata));
    await assertFails(deleteObject(ownerRef));
  } finally {
    if ((await getDoc(group)).data()?.ownerUid !== owner || !path.includes(runId)) throw new Error("Wrong Storage test fixture owner.");
    await environment.withSecurityRulesDisabled(async (context) => {
      try { await deleteObject(ref(context.storage(bucket), path)); }
      catch (error) {
        if (!(error instanceof Error) || !("code" in error) || error.code !== "storage/object-not-found") throw error;
      }
    });
    await deleteDoc(publicGroup);
    await deleteDoc(group);
  }
});
