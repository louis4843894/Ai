import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectFirestoreEmulator, doc, getDocFromServer, getFirestore, serverTimestamp, writeBatch, type Firestore,
} from "firebase/firestore";
import {
  connectStorageEmulator, deleteObject, getMetadata, getStorage, listAll, ref, type FirebaseStorage,
} from "firebase/storage";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { createLocalImageService, imageOrigin } from "../prototypes/image-service";

const run = crypto.randomUUID();
const projectId = "demo-group-buy";
const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5FuQAAAABJRU5ErkJggg==", "base64"));
const secondPng = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"));
let backend: ReturnType<typeof createLocalImageService>;
let db: Firestore;
let storage: FirebaseStorage;
let guest: FirebaseStorage;
let fixture: FirebaseApp;
let client: FirebaseApp;
let groupId: string;
type Account = { localId: string; idToken: string };
let organizer: Account;
let other: Account;

async function register(): Promise<Account> {
  const reply = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-group-buy", {
    method: "POST", redirect: "error", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: crypto.randomUUID() + "@example.test", password: crypto.randomUUID(), returnSecureToken: true }),
  });
  if (!reply.ok) throw new Error("Synthetic Auth Emulator signup failed");
  return reply.json();
}

const route = () => imageOrigin + "/images/" + groupId + "/tea";
const group = () => doc(db, "groups", groupId);
const product = () => doc(group(), "products", "tea");
const mirror = () => doc(db, "publicGroups", groupId);
const objects = async () => (await listAll(ref(storage, "prototype-images/" + groupId + "/tea"))).items;
const currentUrl = async () => (await getDocFromServer(product())).get("imageUrl");
function send(method: string, account?: Account, etag = '""', body?: Uint8Array<ArrayBuffer>, url = route(), type = "image/png") {
  const headers = new Headers({ "content-type": type, "if-match": etag });
  if (account) headers.set("authorization", "Bearer " + account.idToken);
  return backend.fetch(new Request(url, { method, headers, body }));
}

beforeAll(async () => {
  backend = createLocalImageService(run);
  [organizer, other] = await Promise.all([register(), register()]);
  const config = { projectId, storageBucket: projectId + ".appspot.com" };
  fixture = initializeApp(config, "photo-fixture-" + run);
  client = initializeApp(config, "photo-guest-" + run);
  db = getFirestore(fixture, "group-buy");
  storage = getStorage(fixture);
  guest = getStorage(client);
  connectFirestoreEmulator(db, "127.0.0.1", 8080, { mockUserToken: "owner" });
  connectStorageEmulator(storage, "127.0.0.1", 9199, { mockUserToken: "owner" });
  connectStorageEmulator(guest, "127.0.0.1", 9199);
});

beforeEach(async () => {
  groupId = "photo-" + run + "-" + crypto.randomUUID();
  const batch = writeBatch(db);
  batch.set(group(), { ownerUid: organizer.localId, status: "draft", updatedAt: serverTimestamp() });
  batch.set(product(), { name: "茶", description: "原型", imageUrl: "", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  await batch.commit();
});

afterEach(async () => {
  if (!groupId.startsWith("photo-" + run + "-") || (await getDocFromServer(group())).get("ownerUid") !== organizer.localId) {
    throw new Error("Unexpected prototype fixture ownership");
  }
  for (const image of await objects()) await deleteObject(image);
  const batch = writeBatch(db);
  batch.delete(product());
  batch.delete(mirror());
  batch.delete(group());
  await batch.commit();
});

afterAll(async () => {
  if (backend) await backend.close();
  if (client) await deleteApp(client);
  if (fixture) await deleteApp(fixture);
});

it("US-03 AC01/06 prototype: only a verified draft owner can attach a private image or remove it", async () => {
  expect((await send("PUT", undefined, '""', png)).status).toBe(401);
  expect((await send("PUT", { localId: organizer.localId, idToken: "invalid" }, '""', png)).status).toBe(401);
  expect((await send("PUT", other, '""', png)).status).toBe(403);
  expect((await send("PUT", organizer, '""', png, route() + "/extra")).status).toBe(404);
  expect((await objects()).length).toBe(0);
  const result = await send("PUT", organizer, '""', png);
  expect(result.status).toBe(204);
  const url = result.headers.get("location")!;
  const revision = result.headers.get("etag")!;
  expect(new URL(url).search).toBe("");
  expect(await currentUrl()).toBe(url);
  expect((await send("GET", undefined, "", undefined, url)).status).toBe(403);
  expect((await send("GET", other, "", undefined, url)).status).toBe(403);
  const read = await send("GET", organizer, "", undefined, url);
  expect(read.status).toBe(200);
  expect(new Uint8Array(await read.arrayBuffer())).toEqual(png);
  const [saved] = await objects();
  await expect(getMetadata(ref(guest, saved.fullPath))).rejects.toMatchObject({ code: "storage/unauthorized" });
  expect((await send("DELETE", other, revision)).status).toBe(403);
  expect((await send("DELETE", organizer, revision)).status).toBe(204);
  expect(await currentUrl()).toBe("");
  expect((await objects()).length).toBe(0);
});

it("US-03 AC05/06 prototype: invalid uploads never change the existing image", async () => {
  const original = await send("PUT", organizer, '""', png);
  expect(original.status).toBe(204);
  const tag = original.headers.get("etag")!;
  expect((await send("PUT", organizer, tag, new Uint8Array())).status).toBe(400);
  expect((await send("PUT", organizer, tag, new Uint8Array(5242881))).status).toBe(413);
  expect((await send("PUT", organizer, tag, png, route(), "image/jpeg")).status).toBe(415);
  expect((await send("PUT", organizer, tag, png, route(), "text/plain")).status).toBe(415);
  expect(await currentUrl()).toBe(original.headers.get("location"));
  expect((await objects()).length).toBe(1);
});

it("US-03 AC06 / US-04 prototype: publishing during an upload rejects the edit and removes only the temporary object", async () => {
  const first = await send("PUT", organizer, '""', png);
  expect(first.status).toBe(204);
  const url = first.headers.get("location")!;
  // No buffering or sleeps. The service reads the body only after checking
  // the owner. Publish before returning the bytes for the replacement.
  const body = new ReadableStream({
    async pull(controller) {
      const publish = writeBatch(db);
      publish.update(group(), { status: "open" });
      publish.set(mirror(), { status: "open" });
      await publish.commit();
      controller.enqueue(secondPng);
      controller.close();
    },
  }, { highWaterMark: 0 });
  const init: RequestInit & { duplex: "half" } = {
    method: "PUT", body, duplex: "half",
    headers: { "content-type": "image/png", "if-match": first.headers.get("etag")!, authorization: "Bearer " + organizer.idToken },
  };
  const response = await backend.fetch(new Request(route(), init));
  expect(response.status).toBe(403);
  expect(await currentUrl()).toBe(url);
  expect((await objects()).map((item) => item.name)).toEqual([url.split("/").at(-1)]);
  const read = await send("GET", undefined, "", undefined, url);
  expect(read.status).toBe(200);
  expect(new Uint8Array(await read.arrayBuffer())).toEqual(png);
});

it("US-03 AC01/06, US-05 AC02 prototype: simultaneous replacements have one winner and publication locks writes", async () => {
  const first = await send("PUT", organizer, '""', png);
  expect(first.status).toBe(204);
  const tag = first.headers.get("etag")!;
  const attempts = await Promise.all([send("PUT", organizer, tag, secondPng), send("PUT", organizer, tag, secondPng)]);
  expect(attempts.map((r) => r.status).sort()).toEqual([204, 412]);
  const winner = attempts.find((response) => response.status === 204)!;
  expect(winner.headers.has("x-cleanup")).toBe(false);
  const url = winner.headers.get("location")!;
  expect(await currentUrl()).toBe(url);
  expect((await objects()).map((item) => item.name)).toEqual([url.split("/").at(-1)]);
  expect((await send("GET", organizer, "", undefined, first.headers.get("location")!)).status).toBe(404);
  const publish = writeBatch(db);
  publish.update(group(), { status: "open" });
  publish.set(mirror(), { status: "open" });
  await publish.commit();
  const read = await send("GET", undefined, "", undefined, url);
  expect(read.status).toBe(200);
  expect(read.headers.get("content-type")).toBe("image/png");
  expect(new Uint8Array(await read.arrayBuffer())).toEqual(secondPng);
  const currentTag = winner.headers.get("etag")!;
  expect((await send("PUT", organizer, currentTag, png)).status).toBe(403);
  expect((await send("DELETE", organizer, currentTag)).status).toBe(403);
  expect(await currentUrl()).toBe(url);
  expect((await objects()).length).toBe(1);
});
