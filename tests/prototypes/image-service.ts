// A server-side Request handler for emulator experiments only. No deployed
// route, open listener, production credentials or client SDK configuration.
import { deleteApp, initializeApp } from "firebase/app";
import { connectFirestoreEmulator, doc, getFirestore, runTransaction, serverTimestamp } from "firebase/firestore";
import { connectStorageEmulator, deleteObject, getBytes, getStorage, ref, uploadBytes } from "firebase/storage";

export const imageOrigin = "https://images.demo-group-buy.invalid";
const limit = 5 * 1024 * 1024;
const projectId = "demo-group-buy";
const objectId = /^[a-f0-9-]{36}$/;
const formats = new Map([
  ["image/png", (b: Buffer) => b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))],
  ["image/jpeg", (b: Buffer) => b[0] === 255 && b[1] === 216 && b[2] === 255],
  ["image/webp", (b: Buffer) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP"],
]);

class Rejection extends Error {
  constructor(readonly status: number) { super("Image request rejected"); }
}

function reply(status: number, body: BodyInit | null = null, headers: Record<string, string> = {}) {
  return new Response(body, { status, headers: {
    "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers,
  } });
}

async function authenticate(request: Request) {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const bearer = header.match(/^Bearer ([^\s]+)$/);
  if (!bearer) throw new Rejection(401);
  // Emulator tokens are unsigned. This endpoint must never authenticate a real user.
  const response = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:lookup?key=demo-group-buy", {
    method: "POST", redirect: "error", headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken: bearer[1] }), signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Rejection(401);
  const data: { users?: { localId?: string; disabled?: boolean }[] } = await response.json();
  const account = data.users?.[0];
  if (!account?.localId || account.disabled) throw new Rejection(401);
  return account.localId;
}

async function imageBytes(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  const check = formats.get(type);
  if (!check) throw new Rejection(415);
  if (Number(request.headers.get("content-length")) > limit) throw new Rejection(413);
  if (!request.body) throw new Rejection(400);
  const chunks: Uint8Array[] = [];
  const reader = request.body.getReader();
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new Rejection(413);
    }
    chunks.push(value);
  }
  if (!total) throw new Rejection(400);
  const bytes = Buffer.concat(chunks);
  if (!check(bytes)) throw new Rejection(415);
  return { bytes, type };
}

export function createLocalImageService(run: string) {
  if (!objectId.test(run) || process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" ||
      process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" ||
      process.env.FIREBASE_STORAGE_EMULATOR_HOST !== "127.0.0.1:9199") {
    throw new Error("All three demo emulators and a unique run ID are required.");
  }
  const app = initializeApp({ projectId, storageBucket: projectId + ".appspot.com" }, "image-service-" + run);
  const db = getFirestore(app, "group-buy");
  const storage = getStorage(app);
  // Privileged operations are confined to the local emulators. The ordinary
  // Storage rules deny clients all direct access to the prototype prefix.
  connectFirestoreEmulator(db, "127.0.0.1", 8080, { mockUserToken: "owner" });
  connectStorageEmulator(storage, "127.0.0.1", 9199, { mockUserToken: "owner" });

  async function handle(request: Request) {
    const url = new URL(request.url);
    const route = url.pathname.match(/^\/images\/([a-z0-9-]+)\/([a-z0-9-]+)(?:\/([a-f0-9-]{36}))?$/);
    if (url.origin !== imageOrigin || url.search || !route || !route[1].startsWith("photo-" + run + "-")) return reply(404);
    const [, groupId, productId, requested] = route;
    const reading = request.method === "GET";
    if (!["GET", "PUT", "DELETE"].includes(request.method) || reading !== Boolean(requested)) return reply(405);
    const uid = await authenticate(request);
    if (!reading && !uid) return reply(401);
    const group = doc(db, "groups", groupId);
    const product = doc(group, "products", productId);
    const mirror = doc(db, "publicGroups", groupId);
    const prefix = imageOrigin + "/images/" + groupId + "/" + productId + "/";
    const object = (id: string) => ref(storage, "prototype-images/" + groupId + "/" + productId + "/" + id);

    // Authorize before accepting bytes, then recheck ownership, publication
    // and the same revision inside the transaction that changes the pointer.
    function authorize(next?: string) {
      return runTransaction(db, async (txn) => {
        const [g, p, published] = await Promise.all([txn.get(group), txn.get(product), txn.get(mirror)]);
        if (!g.exists() || !p.exists()) throw new Rejection(404);
        const status = g.get("status");
        const isOwner = uid !== null && g.get("ownerUid") === uid;
        const isPublic = ["open", "closed", "ordered"].includes(status) && published.get("status") === status;
        if (reading) {
          if (!isPublic && !(status === "draft" && isOwner)) throw new Rejection(403);
        } else if (!isOwner || status !== "draft" || published.exists()) throw new Rejection(403);
        const previous = p.get("imageUrl");
        if (typeof previous !== "string" || (previous && (!previous.startsWith(prefix) || !objectId.test(previous.slice(prefix.length))))) {
          throw new Rejection(409);
        }
        const version = previous.slice(prefix.length);
        if (reading && requested !== version) throw new Rejection(404);
        if (!reading && request.headers.get("if-match") !== '"' + version + '"') throw new Rejection(412);
        if (next !== undefined) {
          txn.update(product, { imageUrl: next, updatedAt: serverTimestamp() });
          txn.update(group, { updatedAt: serverTimestamp() });
        }
        return version;
      });
    }

    if (reading) {
      const current = await authorize();
      const bytes = await getBytes(object(current), limit);
      const type = [...formats].find(([, check]) => check(Buffer.from(bytes)))?.[0];
      if (!type) return reply(415);
      return reply(200, bytes, { "content-type": type, etag: '"' + current + '"' });
    }
    const incoming = request.method === "PUT" ? crypto.randomUUID() : "";
    const next = incoming ? prefix + incoming : "";
    if (incoming) {
      await authorize();
      const { bytes, type } = await imageBytes(request);
      await uploadBytes(object(incoming), bytes, { contentType: type });
    }
    let previous: string;
    try {
      previous = await authorize(next);
    } catch (error) {
      // A rejected precondition is a definite non-commit. For an unknown
      // commit outcome, never risk deleting the active object.
      if (incoming && error instanceof Rejection) await deleteObject(object(incoming));
      throw error;
    }
    const headers: Record<string, string> = { etag: '"' + incoming + '"' };
    if (previous) {
      try { await deleteObject(object(previous)); }
      catch { headers["x-cleanup"] = "pending"; }
    }
    if (incoming) headers.location = next;
    return reply(204, null, headers);
  }
  return {
    async fetch(request: Request) {
      try { return await handle(request); }
      catch (error) { return reply(error instanceof Rejection ? error.status : 503); }
    },
    close: () => deleteApp(app),
  };
}
