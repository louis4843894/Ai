import { readFileSync } from "node:fs";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { Timestamp, collection, connectFirestoreEmulator, deleteDoc, deleteField, doc, getDoc, getDocs, getFirestore, serverTimestamp, setDoc, updateDoc, type Firestore } from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cancelMemberOrder, closeGroup, deleteProduct, getMemberOrder, getOwnedGroup, getPublicGroup, getPublicGroupWithProducts, importDraftProducts, listOrders, listProducts, markGroupOrdered, publishGroup, removeDraftGroup, saveProduct, setGroupHidden, submitOrder, updateMemberOrder, updatePublicDetails } from "../../lib/group-buy-data";
import { calculateOrderTotal } from "../../lib/group-buy-domain";

// Bind the application's real data helpers to the SDK client of an isolated rules-test context.
// The transactions, Firestore responses and rules checks are real.
const binding = vi.hoisted(() => ({ db: null as Firestore | null }));
vi.mock("@/lib/firebase", () => ({
  get db() { return binding.db; },
}));

const runId = crypto.randomUUID();
const owner = `data-owner-${runId}`;
let groupId: string;
let environment: RulesTestEnvironment;
const localApps: FirebaseApp[] = [];

function testClient(uid?: string): Firestore {
  if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080") {
    throw new Error("This suite requires the configured localhost Firestore Emulator.");
  }
  const app = initializeApp({ projectId: "demo-group-buy" }, `group-buy-test-${crypto.randomUUID()}`);
  localApps.push(app);
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, "127.0.0.1", 8080, uid ? { mockUserToken: { sub: uid } } : {});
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
    for (const order of (await getDocs(collection(group, "orders"))).docs) {
      for (const item of (await getDocs(collection(order.ref, "items"))).docs) await deleteDoc(item.ref);
      await deleteDoc(doc(db, "orderNumberReservations", order.data().orderNumber));
      await deleteDoc(order.ref);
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
  it("US-03 AC01/AC06/AC07: stores, reloads, replaces and removes a draft photo, then locks it", async () => {
    const photo = (bytes: number) => `data:image/jpeg;base64,${Buffer.alloc(bytes, 7).toString("base64")}`;
    const id = await saveProduct(groupId, owner, { ...product, imageUrl: photo(200_000) });
    const [first] = await listProducts(groupId);
    expect(first).toMatchObject({ id, imageUrl: photo(200_000) });

    binding.db = testClient(`unrelated-${runId}`);
    await expect(saveProduct(groupId, `unrelated-${runId}`, { ...first, imageUrl: photo(3) })).rejects.toMatchObject({ code: "permission-denied" });
    binding.db = testClient(owner);
    await expect(saveProduct(groupId, owner, { ...first, imageUrl: photo(300_000) })).rejects.toMatchObject({ code: "permission-denied" });
    expect(await listProducts(groupId)).toEqual([first]);

    await saveProduct(groupId, owner, { ...first, imageUrl: photo(3) });
    expect(await listProducts(groupId)).toEqual([{ ...first, imageUrl: photo(3) }]);
    await saveProduct(groupId, owner, { ...first, imageUrl: "" });
    expect(await listProducts(groupId)).toEqual([{ ...first, imageUrl: "" }]);
    await deleteProduct(groupId, owner, first);
    await expect(listProducts(groupId)).resolves.toEqual([]);

    await saveProduct(groupId, owner, { ...product, imageUrl: photo(3) });
    await publishGroup(groupId, owner);
    const [published] = await listProducts(groupId);
    await expect(saveProduct(groupId, owner, { ...published, imageUrl: "" })).rejects.toThrow("鎖定");
    expect(await listProducts(groupId)).toEqual([published]);
  });
  it("US-04 AC02/AC05/AC06 and US-10 AC06: reject incomplete products, publish once, change only filled details, and close idempotently", async () => {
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
    const details = { description: "新的說明", pickupInfo: "新的取貨點", contactInfo: "new@example.test" };
    for (const blank of ["description", "pickupInfo", "contactInfo"]) {
      await expect(updatePublicDetails(groupId, owner, { ...details, [blank]: " " })).rejects.toThrow("不可空白");
    }
    expect(await getPublicGroup(groupId)).toEqual(opened);
    await updatePublicDetails(groupId, owner, details);
    expect(await getPublicGroup(groupId)).toMatchObject(details);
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

  it("US-07 AC03 / US-08 AC03: one order holds any number of products, except in groups published before price lists", async () => {
    await importDraftProducts(groupId, owner, Array.from({ length: 60 }, (_, index) => ({ name: `商品${index}`, variants: [{ name: "單包", price: index }] })));
    await publishGroup(groupId, owner);
    binding.db = testClient();
    const { group, products } = await getPublicGroupWithProducts(groupId);
    expect(Object.keys(group.priceList ?? {})).toHaveLength(60);
    const cart = products.map((item) => ({ productId: item.id, variantId: item.variants[0].id, quantity: 2 }));
    const member = { name: "團員", email: "", phone: "0900-000-000", note: "" };
    const [large, legacy] = [0, 1].map(() => crypto.randomUUID().replaceAll("-", ""));
    await expect(submitOrder(groupId, large, { ...member, email: "guest@example", items: cart })).rejects.toThrow("電子郵件格式不正確");
    await submitOrder(groupId, large, { ...member, items: cart });
    const { items } = await getMemberOrder(groupId, large);
    expect(items).toHaveLength(60);
    expect(calculateOrderTotal(items)).toBe(2 * products.reduce((sum, item) => sum + item.variants[0].price, 0));
    await updateMemberOrder(groupId, large, 1, member, cart.slice(5).map((item) => ({ ...item, quantity: 3 })));
    const edited = await getMemberOrder(groupId, large);
    expect(edited.order.version).toBe(2);
    expect(edited.items.map((item) => item.quantity)).toEqual(Array(55).fill(3));

    await environment.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "publicGroups", groupId), { priceList: deleteField() });
    });
    const before = await getPublicGroupWithProducts(groupId);
    expect(before.group.priceList).toBeNull();
    const labels = (list: typeof products) => list.map((item) => [item.id, item.name, item.variants.map(({ id, name, price }) => [id, name, price])]);
    expect(labels(before.products)).toEqual(labels(products));
    await expect(submitOrder(groupId, legacy, { ...member, items: cart.slice(0, 8) })).rejects.toThrow("較早發布");
    await submitOrder(groupId, legacy, { ...member, items: cart.slice(0, 7) });
    await expect(updateMemberOrder(groupId, legacy, 1, member, cart.slice(0, 8))).rejects.toThrow("較早發布");
    await updateMemberOrder(groupId, legacy, 1, member, cart.slice(7, 14));
    const names = (await getMemberOrder(groupId, legacy)).items.map((item) => item.productName);
    expect(names.sort()).toEqual(products.slice(7, 14).map((item) => item.name).sort());
  });

  it("US-03 AC01 / US-13 AC05: a renamed product frees its old name and a deleted one is not brought back", async () => {
    const names = async () => (await listProducts(groupId)).map((item) => item.name).sort();
    await saveProduct(groupId, owner, product);
    const [tea] = await listProducts(groupId);
    await saveProduct(groupId, owner, { ...tea, name: "奶茶" });
    // Two tabs adding the freed name at once still create one product.
    const added = await Promise.allSettled([1, 2].map(() => saveProduct(groupId, owner, product)));
    expect(added.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    const second = (await listProducts(groupId)).find((item) => item.name === product.name)!;
    await saveProduct(groupId, owner, { ...second, name: "綠茶" });
    await importDraftProducts(groupId, owner, [{ name: product.name, variants: product.variants }]);
    expect(await names()).toEqual(["奶茶", "綠茶", "茶"].sort());
    await expect(saveProduct(groupId, owner, product)).rejects.toThrow("商品名稱已存在");
    await expect(saveProduct(groupId, owner, { ...second, name: "奶茶" })).rejects.toThrow("商品名稱已存在");

    await deleteProduct(groupId, owner, tea);
    await expect(saveProduct(groupId, owner, { ...tea, name: "奶茶" })).rejects.toThrow("已被刪除");
    expect(await names()).toEqual(["綠茶", "茶"].sort());
  });

  it("US-08 AC04/AC05 / US-10 AC03: the organizer can cancel a member's order until the group closes, and other people cannot", async () => {
    await saveProduct(groupId, owner, product);
    await publishGroup(groupId, owner);
    const [{ id: productId, variants: [{ id: variantId }] }] = await listProducts(groupId);
    const contact = { email: "", phone: "0912345678", note: "" };
    const items = [{ productId, variantId, quantity: 2 }];
    const [unwanted, kept] = ["a", "b"].map((letter) => letter.repeat(32));
    binding.db = testClient();
    await submitOrder(groupId, unwanted, { ...contact, name: "惡作劇", items });
    await submitOrder(groupId, kept, { ...contact, name: "一般團員", items });

    // Someone who only has the group link, even another organizer, cannot learn the tokens.
    binding.db = testClient(`unrelated-${runId}`);
    await expect(listOrders(groupId)).rejects.toMatchObject({ code: "permission-denied" });
    await expect(cancelMemberOrder(groupId, "c".repeat(32), 1)).rejects.toThrow("找不到這筆訂單");

    binding.db = testClient(owner);
    const orders = await listOrders(groupId);
    expect(orders.map(({ id, status }) => [id, status]).sort()).toEqual([[unwanted, "active"], [kept, "active"]]);

    // A change the organizer has not seen yet must stop the cancellation.
    binding.db = testClient();
    await updateMemberOrder(groupId, unwanted, 1, { ...contact, name: "惡作劇" }, [{ ...items[0], quantity: 3 }]);
    binding.db = testClient(owner);
    await expect(cancelMemberOrder(groupId, unwanted, 1)).rejects.toThrow("請重新載入");
    await cancelMemberOrder(groupId, unwanted, 2);
    await expect(cancelMemberOrder(groupId, unwanted, 3)).rejects.toThrow("已取消");

    // The member still sees the order and what it held, but cannot bring it back.
    binding.db = testClient();
    expect(await getMemberOrder(groupId, unwanted)).toMatchObject({ order: { name: "惡作劇", status: "cancelled", version: 3 }, items: [{ quantity: 3, subtotal: 270 }] });
    await expect(updateMemberOrder(groupId, unwanted, 3, { ...contact, name: "惡作劇" }, items)).rejects.toThrow("已取消的訂單不能修改");

    binding.db = testClient(owner);
    await closeGroup(groupId, owner);
    await expect(cancelMemberOrder(groupId, kept, 1)).rejects.toThrow("團購已截止");
    await expect(updateDoc(doc(binding.db, "groups", groupId, "orders", kept), { status: "cancelled", version: 2, updatedAt: serverTimestamp() })).rejects.toMatchObject({ code: "permission-denied" });
    expect((await listOrders(groupId)).find(({ id }) => id === kept)).toMatchObject({ status: "active", version: 1 });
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

  it("US-10 AC01 / US-12 AC01: an expired group closes and becomes ordered in one action", async () => {
    await saveProduct(groupId, owner, product);
    await publishGroup(groupId, owner);
    await environment.withSecurityRulesDisabled(async (context) => {
      const past = { deadline: Timestamp.fromMillis(Date.now() - 1000) };
      await updateDoc(doc(context.firestore(), "groups", groupId), past);
      await updateDoc(doc(context.firestore(), "publicGroups", groupId), past);
    });
    const other = `unrelated-${runId}`;
    binding.db = testClient(other);
    await expect(markGroupOrdered(groupId, other, "明天", "越權")).rejects.toMatchObject({ code: "permission-denied" });
    binding.db = testClient(owner);
    expect(await getOwnedGroup(groupId, owner)).toMatchObject({ status: "open", orderedAt: null });
    await markGroupOrdered(groupId, owner, "明天", "可以取貨");
    const ordered = await getOwnedGroup(groupId, owner);
    expect(ordered).toMatchObject({ status: "ordered", orderEta: "明天" });
    expect(ordered.orderedAt).not.toBeNull();
    expect((await getPublicGroup(groupId)).status).toBe("ordered");
    await markGroupOrdered(groupId, owner, "後天", "可以取貨");
    expect((await getOwnedGroup(groupId, owner)).orderedAt).toEqual(ordered.orderedAt);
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
