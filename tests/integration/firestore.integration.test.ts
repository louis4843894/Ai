import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getDoc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { maxOrderQuantity } from "../../lib/group-buy-domain";

const projectId = "demo-group-buy";
const rules = readFileSync("firestore.rules", "utf8");
const runId = crypto.randomUUID();
let groupId: string;
let ownerUid: string;
let orderNumber: string;
let activeOrderTokens = new Set<string>();
let activeReservationNumbers = new Set<string>();

let testEnvironment: RulesTestEnvironment;
type TestFirestore = ReturnType<
  ReturnType<RulesTestEnvironment["unauthenticatedContext"]>["firestore"]
>;

function orderBatch(
  db: TestFirestore,
  token: string,
  reservationToken = token,
  itemValues = { unitPrice: 80, quantity: 2, subtotal: 160 },
) {
  activeOrderTokens.add(token);
  activeReservationNumbers.add(orderNumber);
  const batch = writeBatch(db);
  batch.set(doc(db, "orderNumberReservations", orderNumber), {
    groupId,
    orderToken: reservationToken,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, "groups", groupId, "orders", token), {
    groupId,
    orderNumber,
    name: "整合測試團員",
    email: "integration@example.test",
    phone: "",
    note: runId,
    searchName: "整合測試團員",
    status: "active",
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, "groups", groupId, "orders", token, "items", "tea_large"), {
    groupId,
    productId: "tea",
    productName: "紅茶",
    variantId: "large",
    variantName: "大杯",
    ...itemValues,
    createdAt: serverTimestamp(),
  });
  return batch;
}

async function seedOpenGroup() {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const deadline = Timestamp.fromMillis(Date.now() + 60_000);
    const now = Timestamp.now();
    const batch = writeBatch(db);
    batch.set(doc(db, "groups", groupId), {
      ownerUid,
      name: "整合測試團購",
      description: "隔離的測試資料",
      deadline,
      pickupInfo: "測試取貨點",
      contactInfo: "owner@example.test",
      status: "open",
      orderEta: "",
      progressMessage: "",
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, "publicGroups", groupId), {
      name: "整合測試團購",
      description: "隔離的測試資料",
      deadline,
      pickupInfo: "測試取貨點",
      contactInfo: "owner@example.test",
      status: "open",
      orderEta: "",
      progressMessage: "",
      updatedAt: now,
    });
    batch.set(doc(db, "groups", groupId, "products", "tea"), {
      name: "紅茶",
      description: "",
      imageUrl: "",
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, "groups", groupId, "products", "tea", "variants", "large"), {
      name: "大杯",
      price: 80,
      createdAt: now,
      updatedAt: now,
    });
    await batch.commit();
  });
}

async function seedDraftGroup() {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await updateDoc(doc(db, "groups", groupId), {
      status: "draft",
      updatedAt: Timestamp.now(),
    });
  });
}

async function cleanupTestData() {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const groupRef = doc(db, "groups", groupId);
    const groupSnapshot = await getDoc(groupRef);
    if (!groupSnapshot.exists()) return;
    if (
      groupSnapshot.data().ownerUid !== ownerUid ||
      !groupId.startsWith(`integration-${runId}-`)
    ) {
      throw new Error("Refusing to clean integration data without matching owner and test-run ID.");
    }

    for (const token of activeOrderTokens) {
      const orderRef = doc(db, "groups", groupId, "orders", token);
      const orderSnapshot = await getDoc(orderRef);
      if (!orderSnapshot.exists()) continue;
      if (
        orderSnapshot.data().groupId !== groupId ||
        orderSnapshot.data().note !== runId
      ) {
        throw new Error("Refusing to clean an order without matching group and test-run ID.");
      }
      const items = await getDocs(collection(orderRef, "items"));
      for (const item of items.docs) {
        if (item.data().groupId !== groupId) {
          throw new Error("Refusing to clean an item outside the integration group.");
        }
        await deleteDoc(item.ref);
      }
      await deleteDoc(orderRef);
    }

    for (const number of activeReservationNumbers) {
      const reservationRef = doc(db, "orderNumberReservations", number);
      const reservationSnapshot = await getDoc(reservationRef);
      if (reservationSnapshot.exists()) {
        const reservation = reservationSnapshot.data();
        if (reservation.groupId !== groupId || !activeOrderTokens.has(reservation.orderToken)) {
          throw new Error("Refusing to clean a reservation without matching test ownership.");
        }
        await deleteDoc(reservationRef);
      }
    }

    const productRef = doc(db, "groups", groupId, "products", "tea");
    const variantRef = doc(productRef, "variants", "large");
    const variantSnapshot = await getDoc(variantRef);
    if (variantSnapshot.exists()) {
      if (variantSnapshot.data().name !== "大杯" || variantSnapshot.data().price !== 80) {
        throw new Error("Refusing to clean a product variant not created by this integration test.");
      }
      await deleteDoc(variantRef);
    }
    const productSnapshot = await getDoc(productRef);
    if (productSnapshot.exists()) {
      if (productSnapshot.data().name !== "紅茶") {
        throw new Error("Refusing to clean a product not created by this integration test.");
      }
      await deleteDoc(productRef);
    }

    const publicRef = doc(db, "publicGroups", groupId);
    const publicSnapshot = await getDoc(publicRef);
    if (publicSnapshot.exists()) {
      if (publicSnapshot.data().name !== groupSnapshot.data().name) {
        throw new Error("Refusing to clean a public mirror that does not match the test group.");
      }
      await deleteDoc(publicRef);
    }
    await deleteDoc(groupRef);
  });
}

beforeAll(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId,
    firestore: { rules },
  });
});

beforeEach(async () => {
  groupId = `integration-${runId}-${crypto.randomUUID()}`;
  ownerUid = `owner-${runId}`;
  orderNumber = `GB-${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`;
  activeOrderTokens = new Set();
  activeReservationNumbers = new Set();
  await seedOpenGroup();
});

afterEach(async () => {
  await cleanupTestData();
});

afterAll(async () => {
  await testEnvironment.cleanup();
});

describe("Firestore order integration", () => {
  it("persists one order, its reserved display number, and priced item snapshots atomically", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const token = crypto.randomUUID().replaceAll("-", "");

    await assertSucceeds(orderBatch(guestDb, token).commit());

    const savedOrder = await getDoc(doc(guestDb, "groups", groupId, "orders", token));
    const savedItem = await getDoc(
      doc(guestDb, "groups", groupId, "orders", token, "items", "tea_large"),
    );
    expect(savedOrder.data()?.orderNumber).toBe(orderNumber);
    expect(savedOrder.data()?.version).toBe(1);
    expect(savedItem.data()).toMatchObject({
      productName: "紅茶",
      variantName: "大杯",
      unitPrice: 80,
      quantity: 2,
      subtotal: 160,
    });
    await assertFails(getDoc(doc(guestDb, "orderNumberReservations", orderNumber)));
  });

  it("rejects a reservation whose token does not match the order and leaves no partial writes", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const token = crypto.randomUUID().replaceAll("-", "");
    const mismatchedReservationToken = crypto.randomUUID().replaceAll("-", "");

    await assertFails(orderBatch(guestDb, token, mismatchedReservationToken).commit());
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      expect((await getDoc(doc(db, "groups", groupId, "orders", token))).exists()).toBe(false);
      expect((await getDoc(doc(db, "orderNumberReservations", orderNumber))).exists()).toBe(false);
    });
  });

  it("allows only one concurrent order to reserve the same display number", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const firstToken = crypto.randomUUID().replaceAll("-", "");
    const secondToken = crypto.randomUUID().replaceAll("-", "");

    const results = await Promise.allSettled([
      orderBatch(guestDb, firstToken).commit(),
      orderBatch(guestDb, secondToken).commit(),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const firstOrder = await getDoc(doc(db, "groups", groupId, "orders", firstToken));
      const secondOrder = await getDoc(doc(db, "groups", groupId, "orders", secondToken));
      expect(Number(firstOrder.exists()) + Number(secondOrder.exists())).toBe(1);
      expect((await getDoc(doc(db, "orderNumberReservations", orderNumber))).exists()).toBe(true);
    });
  });

  it("US-07: two guests can concurrently submit independent orders with correct item snapshots", async () => {
    const firstGuest = testEnvironment.unauthenticatedContext().firestore();
    const secondGuest = testEnvironment.unauthenticatedContext().firestore();
    const firstToken = crypto.randomUUID().replaceAll("-", "");
    const secondToken = crypto.randomUUID().replaceAll("-", "");
    const firstNumber = orderNumber;
    const first = orderBatch(firstGuest, firstToken);
    orderNumber = `GB-${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`;
    const second = orderBatch(secondGuest, secondToken, secondToken, { unitPrice: 80, quantity: 3, subtotal: 240 });
    await Promise.all([assertSucceeds(first.commit()), assertSucceeds(second.commit())]);

    const firstOrder = doc(firstGuest, "groups", groupId, "orders", firstToken);
    const secondOrder = doc(secondGuest, "groups", groupId, "orders", secondToken);
    const [firstSnapshot, secondSnapshot, firstItem, secondItem] = await Promise.all([
      getDoc(firstOrder),
      getDoc(secondOrder),
      getDoc(doc(firstOrder, "items", "tea_large")),
      getDoc(doc(secondOrder, "items", "tea_large")),
    ]);
    expect(firstSnapshot.data()).toMatchObject({ orderNumber: firstNumber, version: 1, status: "active" });
    expect(secondSnapshot.data()).toMatchObject({ orderNumber, version: 1, status: "active" });
    expect(firstItem.data()).toMatchObject({ unitPrice: 80, quantity: 2, subtotal: 160 });
    expect(secondItem.data()).toMatchObject({ unitPrice: 80, quantity: 3, subtotal: 240 });
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const admin = context.firestore();
      expect((await getDoc(doc(admin, "orderNumberReservations", firstNumber))).data()).toMatchObject({ orderToken: firstToken });
      expect((await getDoc(doc(admin, "orderNumberReservations", orderNumber))).data()).toMatchObject({ orderToken: secondToken });
    });
  });

  it("US-07 AC02: rejects a forged price or quantity without order or reservation writes", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const token = crypto.randomUUID().replaceAll("-", "");
    await assertFails(orderBatch(guestDb, token, token, { unitPrice: 1, quantity: 2, subtotal: 2 }).commit());
    for (const quantity of [0, -1, 1.5, maxOrderQuantity + 1, 99_999_999_999_999]) {
      await assertFails(orderBatch(guestDb, token, token, { unitPrice: 80, quantity, subtotal: 80 * quantity }).commit());
    }
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      expect((await getDoc(doc(db, "groups", groupId, "orders", token))).exists()).toBe(false);
      expect((await getDoc(doc(db, "orderNumberReservations", orderNumber))).exists()).toBe(false);
    });
  });

  it("US-07 AC02: checks order items against the published price list instead of the product documents", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const token = crypto.randomUUID().replaceAll("-", "");
    const publishedAs = (priceList: unknown) => testEnvironment.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "publicGroups", groupId), { priceList });
    });
    const tea = (name: string, variantName: string, price: number) => ({ tea: { name, variants: { large: { name: variantName, price } } } });
    for (const priceList of [{}, { tea: { name: "紅茶", variants: {} } }, tea("綠茶", "大杯", 80), tea("紅茶", "小杯", 80), tea("紅茶", "大杯", 81)]) {
      await publishedAs(priceList);
      await assertFails(orderBatch(guestDb, token).commit());
    }
    await publishedAs(tea("紅茶", "大杯", -80));
    await assertFails(orderBatch(guestDb, token, token, { unitPrice: -80, quantity: 2, subtotal: -160 }).commit());
    await publishedAs(tea("紅茶", "大杯", 90));
    await assertSucceeds(orderBatch(guestDb, token, token, { unitPrice: 90, quantity: 2, subtotal: 180 }).commit());
  });

  it("US-08 AC04/AC05/AC07: rejects a stale update and preserves cancelled order snapshots", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const token = crypto.randomUUID().replaceAll("-", "");
    await assertSucceeds(orderBatch(guestDb, token).commit());
    const ref = doc(guestDb, "groups", groupId, "orders", token);
    const itemRef = doc(ref, "items", "tea_large");
    await assertSucceeds(updateDoc(ref, { name: "更新名稱", searchName: "更新名稱", version: 2, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { name: "過時名稱", version: 2, updatedAt: serverTimestamp() }));
    expect((await getDoc(ref)).data()).toMatchObject({ name: "更新名稱", version: 2, status: "active" });
    await assertSucceeds(updateDoc(ref, { status: "cancelled", version: 3, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { status: "active", version: 4, updatedAt: serverTimestamp() }));
    expect((await getDoc(ref)).data()).toMatchObject({ status: "cancelled", version: 3 });
    expect((await getDoc(itemRef)).data()).toMatchObject({ unitPrice: 80, quantity: 2, subtotal: 160 });
  });

  it("US-08 AC02/AC03: updates item snapshots only with a valid order-version increment", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const token = crypto.randomUUID().replaceAll("-", "");
    await assertSucceeds(orderBatch(guestDb, token).commit());
    const ref = doc(guestDb, "groups", groupId, "orders", token);
    const itemRef = doc(ref, "items", "tea_large");
    await assertFails(updateDoc(itemRef, { quantity: 3, subtotal: 240, createdAt: serverTimestamp() }));
    const edit = writeBatch(guestDb);
    edit.update(ref, { version: 2, updatedAt: serverTimestamp() });
    edit.update(itemRef, { quantity: 3, subtotal: 240, createdAt: serverTimestamp() });
    await assertSucceeds(edit.commit());
    expect((await getDoc(ref)).data()?.version).toBe(2);
    expect((await getDoc(itemRef)).data()).toMatchObject({ unitPrice: 80, quantity: 3, subtotal: 240 });
    const forged = writeBatch(guestDb);
    forged.update(ref, { version: 3, updatedAt: serverTimestamp() });
    forged.update(itemRef, { unitPrice: 1, quantity: 3, subtotal: 3, createdAt: serverTimestamp() });
    await assertFails(forged.commit());
    const change = (quantity: number) => {
      const batch = writeBatch(guestDb);
      batch.update(ref, { version: 3, updatedAt: serverTimestamp() });
      batch.update(itemRef, { quantity, subtotal: 80 * quantity, createdAt: serverTimestamp() });
      return batch.commit();
    };
    await assertFails(change(maxOrderQuantity + 1));
    expect((await getDoc(ref)).data()?.version).toBe(2);
    expect((await getDoc(itemRef)).data()).toMatchObject({ unitPrice: 80, quantity: 3, subtotal: 240 });
    await assertSucceeds(change(maxOrderQuantity));
    expect((await getDoc(itemRef)).data()).toMatchObject({ quantity: maxOrderQuantity, subtotal: 80 * maxOrderQuantity });
  });

  it("US-02 AC05: refuses order creation when the private group is a draft even with a stale public mirror", async () => {
    await seedDraftGroup();
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const token = crypto.randomUUID().replaceAll("-", "");
    await assertFails(orderBatch(guestDb, token).commit());
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      expect((await getDoc(doc(db, "groups", groupId, "orders", token))).exists()).toBe(false);
      expect((await getDoc(doc(db, "orderNumberReservations", orderNumber))).exists()).toBe(false);
    });
  });

  it("US-08 AC06/US-10 AC03/AC05: closing races with submission, then all later writes are rejected", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();
    const existingToken = crypto.randomUUID().replaceAll("-", "");
    await assertSucceeds(orderBatch(guestDb, existingToken).commit());
    orderNumber = `GB-${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`;
    const token = crypto.randomUUID().replaceAll("-", "");
    const groupRef = doc(ownerDb, "groups", groupId);
    const close = writeBatch(ownerDb);
    close.update(groupRef, { status: "closed", updatedAt: serverTimestamp() });
    close.update(doc(ownerDb, "publicGroups", groupId), { status: "closed", updatedAt: serverTimestamp() });
    const [submitted, closed] = await Promise.allSettled([orderBatch(guestDb, token).commit(), close.commit()]);
    expect(closed.status).toBe("fulfilled");
    const closedGroup = (await getDoc(groupRef)).data();
    expect(closedGroup?.status).toBe("closed");
    const accepted = await getDoc(doc(guestDb, "groups", groupId, "orders", token));
    expect(accepted.exists()).toBe(submitted.status === "fulfilled");
    if (accepted.exists()) {
      expect(accepted.data().createdAt.toMillis()).toBeLessThanOrEqual(closedGroup?.updatedAt.toMillis());
    }
    const existingOrder = doc(guestDb, "groups", groupId, "orders", existingToken);
    await assertFails(updateDoc(existingOrder, { name: "截止後修改", searchName: "截止後修改", version: 2, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(existingOrder, { status: "cancelled", version: 2, updatedAt: serverTimestamp() }));
    expect((await getDoc(existingOrder)).data()).toMatchObject({ name: "整合測試團員", status: "active", version: 1 });
    orderNumber = `GB-${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`;
    const later = crypto.randomUUID().replaceAll("-", "");
    await assertFails(orderBatch(guestDb, later).commit());
    expect((await getDoc(doc(guestDb, "groups", groupId, "orders", later))).exists()).toBe(false);
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      expect((await getDoc(doc(context.firestore(), "orderNumberReservations", orderNumber))).exists()).toBe(false);
    });
  });

  it("US-10 AC03: once the trusted clock reaches deadline, create, edit and cancellation remain unchanged", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const token = crypto.randomUUID().replaceAll("-", "");
    await assertSucceeds(orderBatch(guestDb, token).commit());
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const deadline = Timestamp.fromMillis(Date.now() - 1_000);
      const clock = writeBatch(db);
      clock.update(doc(db, "groups", groupId), { deadline });
      clock.update(doc(db, "publicGroups", groupId), { deadline });
      await clock.commit();
    });
    const current = doc(guestDb, "groups", groupId, "orders", token);
    const prior = (await getDoc(current)).data();
    await assertFails(updateDoc(current, { name: "逾期修改", searchName: "逾期修改", version: 2, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(current, { status: "cancelled", version: 2, updatedAt: serverTimestamp() }));
    expect((await getDoc(current)).data()).toEqual(prior);
    orderNumber = `GB-${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`;
    const next = crypto.randomUUID().replaceAll("-", "");
    await assertFails(orderBatch(guestDb, next).commit());
    expect((await getDoc(doc(guestDb, "groups", groupId, "orders", next))).exists()).toBe(false);
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      expect((await getDoc(doc(context.firestore(), "orderNumberReservations", orderNumber))).exists()).toBe(false);
    });
  });

  it("rejects an invalid product import batch without partial writes", async () => {
    await seedDraftGroup();
    const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();
    const groupRef = doc(ownerDb, "groups", groupId);
    const groupBefore = await getDoc(groupRef);
    const updatedAtBefore = groupBefore.data()?.updatedAt.toMillis();
    const batch = writeBatch(ownerDb);

    batch.update(groupRef, { updatedAt: serverTimestamp() });
    batch.set(doc(ownerDb, "groups", groupId, "products", "import-product"), {
      name: "匯入商品",
      description: "",
      imageUrl: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(
      ownerDb,
      "groups",
      groupId,
      "products",
      "import-product",
      "variants",
      "invalid-price",
    ), {
      name: "無效價格",
      price: -1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await assertFails(batch.commit());
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      expect((await getDoc(doc(db, "groups", groupId, "products", "import-product"))).exists())
        .toBe(false);
      expect((await getDoc(doc(
        db,
        "groups",
        groupId,
        "products",
        "import-product",
        "variants",
        "invalid-price",
      ))).exists())
        .toBe(false);
      expect((await getDoc(groupRef)).data()?.updatedAt.toMillis()).toBe(updatedAtBefore);
    });
  });

  it("US-13 AC05: atomically creates a new product and its variants in one draft batch", async () => {
    await seedDraftGroup();
    const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();
    const groupRef = doc(ownerDb, "groups", groupId);
    const name = `匯入商品-${runId}`;
    const productRef = doc(groupRef, "products", `import-${runId}`);
    const variantRef = doc(productRef, "variants", "standard");
    const batch = writeBatch(ownerDb);
    batch.update(groupRef, { updatedAt: serverTimestamp() });
    batch.set(productRef, { name, description: "", imageUrl: "", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(variantRef, { name: "標準", price: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    try {
      await assertSucceeds(batch.commit());
      expect((await getDoc(productRef)).data()?.name).toBe(name);
      expect((await getDoc(variantRef)).data()).toMatchObject({ name: "標準", price: 0 });
    } finally {
      await testEnvironment.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();
        const ref = doc(db, "groups", groupId, "products", `import-${runId}`);
        const snapshot = await getDoc(ref);
        if (!snapshot.exists()) return;
        const owningGroup = await getDoc(doc(db, "groups", groupId));
        if (owningGroup.data()?.ownerUid !== ownerUid || snapshot.data().name !== name) {
          throw new Error("Refusing to clean unrelated product data.");
        }
        await deleteDoc(doc(ref, "variants", "standard"));
        await deleteDoc(ref);
      });
    }
  });
});
