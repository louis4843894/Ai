import { readFileSync } from "node:fs";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { Timestamp, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, setDoc, type Firestore } from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeGroup, getOwnedGroup, getPublicGroup, importDraftProducts, markGroupOrdered, publishGroup, saveProduct } from "../../lib/group-buy-data";

// Bind the application's real data helpers to the SDK client of an isolated rules-test context.
// The transactions, Firestore responses and rules checks are real.
const binding = vi.hoisted(() => ({ db: null as Firestore | null }));
vi.mock("@/lib/firebase", () => ({ get db() { return binding.db; }, storage: null }));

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
});
