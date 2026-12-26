import { readFileSync } from "node:fs";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { Timestamp, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, setDoc, type Firestore } from "firebase/firestore";
import { connectStorageEmulator, getMetadata, getStorage, ref, type FirebaseStorage } from "firebase/storage";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeGroup, createDraftGroup, createProductDocumentId, deleteProduct, getOwnedGroup, getPublicGroup, importDraftProducts, listProducts, markGroupOrdered, publishGroup, removeDraftGroup, removeProductImage, saveProduct, setGroupHidden, uploadProductImage } from "../../lib/group-buy-data";

// Bind the application's real data helpers to the SDK client of an isolated rules-test context.
// The transactions, Firestore responses and rules checks are real.
const binding = vi.hoisted(() => ({ db: null as Firestore | null, storage: null as FirebaseStorage | null }));
vi.mock("@/lib/firebase", () => ({
  get db() { return binding.db; },
  get storage() { return binding.storage; },
}));

const runId = crypto.randomUUID();
const owner = `data-owner-${runId}`;
let groupId: string;
let environment: RulesTestEnvironment;
const localApps: FirebaseApp[] = [];

function testClient(uid: string): Firestore {
  if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080") {
    throw new Error("This suite requires the configured localhost Firestore Emulator.");
  }
  const app = initializeApp({ projectId: "demo-group-buy" }, `group-buy-test-${crypto.randomUUID()}`);
  localApps.push(app);
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, "127.0.0.1", 8080, { mockUserToken: { sub: uid } });
  return firestore;
}

beforeAll(async () => {
  environment = await initializeTestEnvironment({ projectId: "demo-group-buy", firestore: { rules: readFileSync("firestore.rules", "utf8") } });
});

beforeEach(async () => {
  groupId = `data-${runId}-${crypto.randomUUID()}`;
  binding.db = testClient(owner);
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "groups", groupId), {
      ownerUid: owner, name: "資料層隔離草稿", description: "測試", deadline: Timestamp.fromMillis(Date.now() + 120_000),
      pickupInfo: "測試站", contactInfo: "fixture@example.test", status: "draft", orderEta: "", progressMessage: "",
      createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    });
  });
});

afterEach(async () => {
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const group = doc(db, "groups", groupId);
    const snapshot = await getDoc(group);
    if (!snapshot.exists()) return;
    if (!groupId.startsWith(`data-${runId}-`) || snapshot.data().ownerUid !== owner) {
      throw new Error("Refusing to clean data outside the current fixture");
    }
    for (const product of (await getDocs(collection(group, "products"))).docs) {
      for (const variant of (await getDocs(collection(product.ref, "variants"))).docs) await deleteDoc(variant.ref);
      await deleteDoc(product.ref);
    }
    const publicRef = doc(db, "publicGroups", groupId);
    if ((await getDoc(publicRef)).exists()) await deleteDoc(publicRef);
    await deleteDoc(group);
  });
  binding.db = null;
  await Promise.all(localApps.splice(0).map(deleteApp));
});

afterAll(async () => { await environment.cleanup(); });

const product = { name: "茶", description: "測試", imageUrl: "", variants: [{ name: "大杯", price: 90 }] };

describe("Group-buy data helpers with isolated Firestore", () => {
  it("US-03 AC01: uploads, stores, reloads and replaces a draft photo using both emulators", async () => {
    if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" || process.env.FIREBASE_STORAGE_EMULATOR_HOST !== "127.0.0.1:9199") {
      throw new Error("Both local emulators are required for the image workflow.");
    }
    const app = initializeApp({ projectId: "demo-group-buy" }, `product-replacement-${runId}`);
    const cleanupApp = initializeApp({ projectId: "demo-group-buy" }, `product-replacement-cleanup-${runId}`);
    localApps.push(app, cleanupApp);
    const storage = getStorage(app, "gs://demo-group-buy.appspot.com");
    const namedDb = getFirestore(app, "group-buy");
    const cleanupDb = getFirestore(cleanupApp, "group-buy");
    connectFirestoreEmulator(namedDb, "127.0.0.1", 8080, { mockUserToken: { sub: owner } });
    connectFirestoreEmulator(cleanupDb, "127.0.0.1", 8080, { mockUserToken: "owner" });
    connectStorageEmulator(storage, "127.0.0.1", 9199, { mockUserToken: { sub: owner } });
    binding.db = namedDb;
    binding.storage = storage;
    const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5FuQAAAABJRU5ErkJggg==", "base64"));
    const uploaded: string[] = [];
    let draftId: string | undefined;
    try {
      draftId = await createDraftGroup(owner);
      const productId = await createProductDocumentId(product.name);
      const first = await uploadProductImage(draftId, productId, new File([png], "first.png", { type: "image/png" }));
      uploaded.push(first);
      async function useHttpsForFirestore(emulatorUrl: string) {
        const url = new URL(emulatorUrl);
        expect(url.origin).toBe("http://127.0.0.1:9199");
        const download = await fetch(url);
        expect(download.ok).toBe(true);
        expect(new Uint8Array(await download.arrayBuffer())).toEqual(png);
        // This fixture changes only the URL scheme submitted to Firestore.
        // Upload, metadata, image bytes, authorization and persistence are real.
        url.protocol = "https:";
        return url.href;
      }
      const firstUrl = await useHttpsForFirestore(first);
      await expect(saveProduct(draftId, owner, { ...product, imageUrl: firstUrl })).resolves.toBe(productId);
      const [before] = await listProducts(draftId);
      expect(before).toMatchObject({ id: productId, name: product.name, imageUrl: firstUrl });

      const second = await uploadProductImage(draftId, productId, new File([png], "second.png", { type: "image/png" }));
      uploaded.push(second);
      const secondUrl = await useHttpsForFirestore(second);
      expect(ref(storage, secondUrl).fullPath).not.toBe(ref(storage, firstUrl).fullPath);
      await saveProduct(draftId, owner, { ...before, imageUrl: secondUrl });
      await removeProductImage(firstUrl);
      await expect(getMetadata(ref(storage, firstUrl))).rejects.toMatchObject({ code: "storage/object-not-found" });
      const [after] = await listProducts(draftId);
      expect(after).toEqual({ ...before, imageUrl: secondUrl });
      await deleteProduct(draftId, owner, after);
      await expect(getMetadata(ref(storage, secondUrl))).rejects.toMatchObject({ code: "storage/object-not-found" });
      await expect(listProducts(draftId)).resolves.toEqual([]);
    } finally {
      try {
        if (draftId) {
          const group = doc(cleanupDb, "groups", draftId);
          const snapshot = await getDoc(group);
          if (snapshot.data()?.ownerUid !== owner) throw new Error("Unexpected image fixture owner.");
          for (const url of uploaded) {
            if (!ref(storage, url).fullPath.startsWith(`group-images/${draftId}/`)) throw new Error("Unexpected image fixture path.");
            try {
              await removeProductImage(url);
            } catch (error) {
              if (!(error instanceof Error) || !("code" in error) || error.code !== "storage/object-not-found") throw error;
            }
          }
          for (const entry of (await getDocs(collection(group, "products"))).docs) {
            for (const variant of (await getDocs(collection(entry.ref, "variants"))).docs) await deleteDoc(variant.ref);
            await deleteDoc(entry.ref);
          }
          await deleteDoc(group);
        }
      } finally {
        binding.storage = null;
      }
    }
  });
  it("US-04 AC02/AC05 and US-10 AC06: reject incomplete products, publish once, and close idempotently", async () => {
    await expect(publishGroup(groupId, owner)).rejects.toThrow("至少需要一項商品");
    await environment.withSecurityRulesDisabled(async (context) => {
      const ref = doc(context.firestore(), "groups", groupId, "products", "missing-variants");
      await setDoc(ref, { name: "缺規格", description: "", imageUrl: "", createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    });
    await expect(publishGroup(groupId, owner)).rejects.toThrow("每項商品都要有規格");
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      expect((await getDoc(doc(db, "publicGroups", groupId))).exists()).toBe(false);
      await deleteDoc(doc(db, "groups", groupId, "products", "missing-variants"));
    });
    await saveProduct(groupId, owner, product);
    await publishGroup(groupId, owner);
    const opened = await getPublicGroup(groupId);
    await publishGroup(groupId, owner);
    expect(await getPublicGroup(groupId)).toEqual(opened);
    expect(opened.status).toBe("open");
    await closeGroup(groupId, owner);
    const closed = await getPublicGroup(groupId);
    await closeGroup(groupId, owner);
    expect(await getPublicGroup(groupId)).toEqual(closed);
    expect((await getOwnedGroup(groupId, owner)).status).toBe("closed");
    await expect(publishGroup(groupId, owner)).rejects.toThrow("不能重新開放");
  });

  it("US-13 AC06/AC07: rejects mixed invalid, duplicate, foreign, and stale imports without partial writes", async () => {
    const original = await saveProduct(groupId, owner, product);
    const candidate = { name: "新商品", variants: [{ name: "新規格", price: 10 }] };
    const attempt = [{ name: "無效商品", variants: [{ name: "規格", price: -1 }] }, candidate];
    await expect(importDraftProducts(groupId, owner, attempt)).rejects.toThrow("匯入規格名稱");
    await expect(importDraftProducts(groupId, owner, [candidate, { name: " 茶 ", variants: product.variants }])).rejects.toThrow("商品名稱已存在");
    binding.db = testClient(`unrelated-${runId}`);
    await expect(importDraftProducts(groupId, `unrelated-${runId}`, [candidate])).rejects.toMatchObject({ code: "permission-denied" });
    binding.db = testClient(owner);
    await publishGroup(groupId, owner);
    await expect(importDraftProducts(groupId, owner, [candidate])).rejects.toThrow(/草稿|發布/);
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const saved = await getDocs(collection(db, "groups", groupId, "products"));
      expect(saved.docs.map((item) => ({ id: item.id, name: item.data().name }))).toEqual([{ id: original, name: "茶" }]);
      const variants = await getDocs(collection(saved.docs[0].ref, "variants"));
      expect(variants.docs.map((item) => ({ name: item.data().name, price: item.data().price }))).toEqual([{ name: "大杯", price: 90 }]);
    });
  });

  it("US-12 AC01: draft and open groups cannot be marked ordered before closing", async () => {
    await expect(markGroupOrdered(groupId, owner, "明天", "未結單")).rejects.toMatchObject({ code: "permission-denied" });
    expect((await getOwnedGroup(groupId, owner)).status).toBe("draft");
    await saveProduct(groupId, owner, product);
    await publishGroup(groupId, owner);
    await expect(markGroupOrdered(groupId, owner, "明天", "未結單")).rejects.toThrow("請先結單");
    expect((await getPublicGroup(groupId)).status).toBe("open");
    await closeGroup(groupId, owner);
    await markGroupOrdered(groupId, owner, "明天", "可以取貨");
    expect(await getPublicGroup(groupId)).toMatchObject({ status: "ordered", orderEta: "明天", progressMessage: "可以取貨" });
  });

  it("deletes a draft with every product and variant", async () => {
    await saveProduct(groupId, owner, product);
    await saveProduct(groupId, owner, { ...product, name: "咖啡" });
    const productRefs = (await listProducts(groupId)).map((item) => ({ id: item.id, variants: item.variants.map(({ id }) => id) }));
    await expect(removeDraftGroup(groupId, "someone-else")).rejects.toThrow("權限");
    expect(await listProducts(groupId)).toHaveLength(2);
    await removeDraftGroup(groupId, owner);
    await environment.withSecurityRulesDisabled(async (context) => {
      const group = doc(context.firestore(), "groups", groupId);
      expect((await getDoc(group)).exists()).toBe(false);
      for (const item of productRefs) {
        expect((await getDoc(doc(group, "products", item.id))).exists()).toBe(false);
        for (const id of item.variants) expect((await getDoc(doc(group, "products", item.id, "variants", id))).exists()).toBe(false);
      }
    });
  });

  it("hides and restores a published group while members can still open it", async () => {
    await expect(setGroupHidden(groupId, owner, true)).rejects.toThrow("草稿");
    await saveProduct(groupId, owner, product);
    await publishGroup(groupId, owner);
    await expect(removeDraftGroup(groupId, owner)).rejects.toThrow("不能刪除");
    expect(await listProducts(groupId)).toHaveLength(1);
    await setGroupHidden(groupId, owner, true);
    expect(await getOwnedGroup(groupId, owner)).toMatchObject({ hidden: true, status: "open" });
    expect((await getPublicGroup(groupId)).status).toBe("open");
    await closeGroup(groupId, owner);
    await setGroupHidden(groupId, owner, false);
    expect(await getOwnedGroup(groupId, owner)).toMatchObject({ hidden: false, status: "closed" });
  });
});
