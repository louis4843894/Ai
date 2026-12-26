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
  deleteField,
  doc,
  getDocs,
  getDoc,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { maxPrice } from "../../lib/group-buy-domain";

const projectId = "demo-group-buy";
const rules = readFileSync("firestore.rules", "utf8");
const runId = crypto.randomUUID();

let groupId: string;
let ownerUid: string;
let token: string;
let otherToken: string;
let reservationNumbers: string[] = [];
let orderTokens: string[] = [];
let testEnvironment: RulesTestEnvironment;

function groupData(
  status: "draft" | "open" | "closed" | "ordered",
  deadline: Timestamp,
) {
  const now = Timestamp.now();
  return {
    ownerUid,
    name: "測試團購",
    description: "測試說明",
    deadline,
    pickupInfo: "測試取貨",
    contactInfo: "owner@example.test",
    status,
    orderEta: "",
    progressMessage: "",
    createdAt: now,
    updatedAt: now,
  };
}

function publicGroupData(status: "open" | "closed" | "ordered", deadline: Timestamp) {
  const now = Timestamp.now();
  return {
    name: "測試團購",
    description: "測試說明",
    deadline,
    pickupInfo: "測試取貨",
    contactInfo: "owner@example.test",
    status,
    orderEta: "",
    progressMessage: "",
    updatedAt: now,
  };
}

async function seedPublishedGroup(deadline: Timestamp) {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const batch = writeBatch(db);
    batch.set(doc(db, "groups", groupId), groupData("open", deadline));
    batch.set(doc(db, "publicGroups", groupId), publicGroupData("open", deadline));
    batch.set(doc(db, "groups", groupId, "products", "product-1"), {
      name: "紅茶",
      description: "",
      imageUrl: "",
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    batch.set(doc(db, "groups", groupId, "products", "product-1", "variants", "variant-1"), {
      name: "大杯",
      price: 80,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    await batch.commit();
  });
}

function makeOrderNumber(): string {
  const number = `GB-${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`;
  reservationNumbers.push(number);
  return number;
}

async function cleanupTestData() {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const groupRef = doc(db, "groups", groupId);
    const groupSnapshot = await getDoc(groupRef);
    if (!groupSnapshot.exists()) return;
    if (
      groupSnapshot.data().ownerUid !== ownerUid ||
      !groupId.startsWith(`group-${runId}-`)
    ) {
      throw new Error("Refusing to clean Rules-test data without matching owner and test-run ID.");
    }

    for (const orderToken of orderTokens) {
      const orderRef = doc(db, "groups", groupId, "orders", orderToken);
      const orderSnapshot = await getDoc(orderRef);
      if (!orderSnapshot.exists()) continue;
      if (orderSnapshot.data().groupId !== groupId || orderSnapshot.data().note !== runId) {
        throw new Error("Refusing to clean an order without matching group and test-run ID.");
      }
      const items = await getDocs(collection(orderRef, "items"));
      for (const item of items.docs) {
        if (item.data().groupId !== groupId) {
          throw new Error("Refusing to clean an order item outside the test group.");
        }
        await deleteDoc(item.ref);
      }
      await deleteDoc(orderRef);
    }

    for (const number of reservationNumbers) {
      const reservationRef = doc(db, "orderNumberReservations", number);
      const reservationSnapshot = await getDoc(reservationRef);
      if (!reservationSnapshot.exists()) continue;
      const reservation = reservationSnapshot.data();
      if (
        reservation.groupId !== groupId ||
        !orderTokens.includes(reservation.orderToken)
      ) {
        throw new Error("Refusing to clean a reservation without matching test ownership.");
      }
      await deleteDoc(reservationRef);
    }

    const products = await getDocs(collection(groupRef, "products"));
    for (const product of products.docs) {
      if (product.data().name !== "紅茶") {
        throw new Error("Refusing to clean a product not created by this Rules test.");
      }
      const variants = await getDocs(collection(product.ref, "variants"));
      for (const variant of variants.docs) {
        if (variant.data().name !== "大杯" || variant.data().price !== 80) {
          throw new Error("Refusing to clean a variant not created by this Rules test.");
        }
        await deleteDoc(variant.ref);
      }
      await deleteDoc(product.ref);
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
  groupId = `group-${runId}-${crypto.randomUUID()}`;
  ownerUid = `owner-${runId}`;
  token = crypto.randomUUID().replaceAll("-", "");
  otherToken = crypto.randomUUID().replaceAll("-", "");
  reservationNumbers = [];
  orderTokens = [];
});

afterEach(async () => {
  await cleanupTestData();
});

afterAll(async () => {
  await testEnvironment.cleanup();
});

describe("Firestore authorization rules", () => {
  it("allows only the organizer to read private group data", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();
    const otherDb = testEnvironment.authenticatedContext(`${ownerUid}-other`).firestore();
    const guestDb = testEnvironment.unauthenticatedContext().firestore();

    await assertSucceeds(getDoc(doc(ownerDb, "groups", groupId)));
    await assertFails(getDoc(doc(otherDb, "groups", groupId)));
    await assertFails(getDoc(doc(guestDb, "groups", groupId)));
    await assertSucceeds(getDoc(doc(guestDb, "publicGroups", groupId)));
  });

  it("prevents another organizer or member from updating a group", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    const otherDb = testEnvironment.authenticatedContext(`${ownerUid}-other`).firestore();
    const memberDb = testEnvironment.authenticatedContext(`${ownerUid}-member`).firestore();

    await assertFails(setDoc(doc(otherDb, "groups", groupId), {
      ...groupData("open", Timestamp.fromMillis(Date.now() + 60_000)),
      description: "未授權修改",
    }));
    await assertFails(updateDoc(doc(memberDb, "groups", groupId), {
      status: "closed",
      updatedAt: serverTimestamp(),
    }));
  });

  it("accepts an order and item only before the trusted deadline", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const batch = writeBatch(guestDb);
    const orderNumber = makeOrderNumber();
    orderTokens.push(token);
    batch.set(doc(guestDb, "orderNumberReservations", orderNumber), {
      groupId,
      orderToken: token,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(guestDb, "groups", groupId, "orders", token), {
      groupId,
      orderNumber,
      name: "甲",
      email: "member@example.test",
      phone: "",
      note: runId,
      searchName: "甲",
      status: "active",
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(
      guestDb,
      "groups",
      groupId,
      "orders",
      token,
      "items",
      "product-1_variant-1",
    ), {
      groupId,
      productId: "product-1",
      productName: "紅茶",
      variantId: "variant-1",
      variantName: "大杯",
      unitPrice: 80,
      quantity: 2,
      subtotal: 160,
      createdAt: serverTimestamp(),
    });

    await assertSucceeds(batch.commit());
    await assertSucceeds(getDoc(doc(guestDb, "groups", groupId, "orders", token)));
    expect((await assertSucceeds(getDoc(doc(guestDb, "groups", groupId, "orders", otherToken)))).exists()).toBe(false);
    await assertFails(getDoc(doc(guestDb, "groups", groupId, "orders", "invalid-token")));
    await assertFails(getDocs(collection(guestDb, "groups", groupId, "orders")));
    await assertFails(getDoc(doc(guestDb, "orderNumberReservations", orderNumber)));
  });

  it("rejects order creation at or after the deadline", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() - 1_000));
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const orderNumber = makeOrderNumber();
    orderTokens.push(token);
    const batch = writeBatch(guestDb);
    batch.set(doc(guestDb, "orderNumberReservations", orderNumber), {
      groupId,
      orderToken: token,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(guestDb, "groups", groupId, "orders", token), {
      groupId,
      orderNumber,
      name: "甲",
      email: "",
      phone: "0912345678",
      note: runId,
      searchName: "甲",
      status: "active",
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await assertFails(batch.commit());
  });

  it("allows draft product writes only to the owner", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), "groups", groupId),
        groupData("draft", Timestamp.fromMillis(Date.now() + 60_000)),
      );
    });
    const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();
    const otherDb = testEnvironment.authenticatedContext(`${ownerUid}-other`).firestore();
    const product = {
      name: "紅茶",
      description: "",
      imageUrl: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const ownerBatch = writeBatch(ownerDb);
    ownerBatch.update(doc(ownerDb, "groups", groupId), { updatedAt: serverTimestamp() });
    ownerBatch.set(doc(ownerDb, "groups", groupId, "products", "product-1"), product);
    await assertSucceeds(ownerBatch.commit());
    await assertFails(setDoc(doc(otherDb, "groups", groupId, "products", "product-2"), product));
  });

  it("US-03 AC05/AC07: stores only bounded JPEG or HTTPS product images and locks them after publishing", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "groups", groupId), groupData("draft", Timestamp.fromMillis(Date.now() + 60_000)));
    });
    const db = testEnvironment.authenticatedContext(ownerUid).firestore();
    const write = (imageUrl: unknown) => {
      const batch = writeBatch(db);
      batch.update(doc(db, "groups", groupId), { updatedAt: serverTimestamp() });
      batch.set(doc(db, "groups", groupId, "products", "product-1"), {
        name: "紅茶", description: "", imageUrl, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      return batch.commit();
    };
    const prefix = "data:image/jpeg;base64,";
    for (const imageUrl of [
      prefix, `${prefix}AA"onerror=`, "data:image/svg+xml;base64,AAAA", "data:text/html;base64,AAAA", "javascript:alert(1)",
      "http://example.test/a.jpg", `https://example.test/${"a".repeat(2048)}`, prefix + "A".repeat(300_001 - prefix.length), 7,
    ]) await assertFails(write(imageUrl));
    await assertSucceeds(write(prefix + "A".repeat(300_000 - prefix.length)));
    const product = doc(db, "groups", groupId, "products", "product-1");
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "groups", groupId), groupData("open", Timestamp.fromMillis(Date.now() + 60_000)));
    });
    await assertFails(updateDoc(product, { imageUrl: "", updatedAt: serverTimestamp() }));
  });

  it("US-03 AC03/AC04: enforces product and variant name lengths of 1-100 and 1-50 characters and whole prices up to 9,999,999", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "groups", groupId), groupData("draft", Timestamp.fromMillis(Date.now() + 60_000)));
    });
    const db = testEnvironment.authenticatedContext(ownerUid).firestore();
    const write = (name: string, variantName: string, price: number) => {
      const batch = writeBatch(db);
      const product = doc(db, "groups", groupId, "products", "product-1");
      const times = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
      batch.update(doc(db, "groups", groupId), { updatedAt: serverTimestamp() });
      batch.set(product, { name, description: "", imageUrl: "", ...times });
      batch.set(doc(product, "variants", "variant-1"), { name: variantName, price, ...times });
      return batch.commit();
    };
    for (const [name, variantName, price] of [
      ["", "杯", 0], ["茶".repeat(101), "杯", 0], ["茶", "", 0], ["茶", "杯".repeat(51), 0], ["茶", "杯", -1], ["茶", "杯", 0.5], ["茶", "杯", maxPrice + 1],
    ] as const) await assertFails(write(name, variantName, price));
    for (const [name, variantName, price] of [["茶", "杯", 0], ["茶".repeat(100), "杯".repeat(50), maxPrice]] as const) {
      await assertSucceeds(write(name, variantName, price));
      await testEnvironment.withSecurityRulesDisabled(async (context) => {
        const product = doc(context.firestore(), "groups", groupId, "products", "product-1");
        await deleteDoc(doc(product, "variants", "variant-1"));
        await deleteDoc(product);
      });
    }
  });

  it("rejects expired draft deadlines at the Firestore boundary", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), "groups", groupId),
        groupData("draft", Timestamp.fromMillis(Date.now() + 60_000)),
      );
    });
      const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();

    await assertFails(updateDoc(doc(ownerDb, "groups", groupId), {
      deadline: Timestamp.fromMillis(Date.now() - 1_000),
      updatedAt: serverTimestamp(),
    }));
  });

  it("does not allow reusing an existing order-number reservation", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const orderNumber = makeOrderNumber();
    const firstToken = token;
    const secondToken = otherToken;
    orderTokens.push(firstToken, secondToken);
    const firstBatch = writeBatch(guestDb);
    firstBatch.set(doc(guestDb, "orderNumberReservations", orderNumber), {
      groupId,
      orderToken: firstToken,
      createdAt: serverTimestamp(),
    });
    firstBatch.set(doc(guestDb, "groups", groupId, "orders", firstToken), {
      groupId,
      orderNumber,
      name: "甲",
      email: "",
      phone: "0912345678",
      note: runId,
      searchName: "甲",
      status: "active",
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(firstBatch.commit());

    const collisionBatch = writeBatch(guestDb);
    collisionBatch.set(doc(guestDb, "orderNumberReservations", orderNumber), {
      groupId,
      orderToken: secondToken,
      createdAt: serverTimestamp(),
    });
    collisionBatch.set(doc(guestDb, "groups", groupId, "orders", secondToken), {
      groupId,
      orderNumber,
      name: "乙",
      email: "",
      phone: "0987654321",
      note: runId,
      searchName: "乙",
      status: "active",
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await assertFails(collisionBatch.commit());
  });

  it("does not expose private order data to a general public-group read", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    const guestDb = testEnvironment.unauthenticatedContext().firestore();

    expect((await assertSucceeds(getDoc(doc(guestDb, "groups", groupId, "orders", token)))).exists()).toBe(false);
    const publicSnapshot = await getDoc(doc(guestDb, "publicGroups", groupId));
    expect(publicSnapshot.exists()).toBe(true);
    expect(publicSnapshot.data()).not.toHaveProperty("ownerUid");
    expect(publicSnapshot.data()).not.toHaveProperty("orders");
    expect(Object.keys(publicSnapshot.data() ?? {}).sort()).toEqual([
      "contactInfo", "deadline", "description", "name", "orderEta", "pickupInfo", "progressMessage", "status", "updatedAt",
    ].sort());
  });

  it("US-02 AC03/AC05: creates a private draft with server timestamps", async () => {
    const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const groupRef = doc(ownerDb, "groups", groupId);
    const deadline = Timestamp.fromMillis(Date.now() + 60_000);
    await assertSucceeds(setDoc(groupRef, {
      ...groupData("draft", deadline), createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    const draft = (await getDoc(groupRef)).data();
    expect(draft).toMatchObject({ ownerUid, status: "draft", name: "測試團購" });
    expect(draft?.createdAt.toMillis()).toBe(draft?.updatedAt.toMillis());
    await assertFails(getDoc(doc(guestDb, "groups", groupId)));
    await assertFails(getDoc(doc(guestDb, "publicGroups", groupId)));
    await assertFails(getDocs(collection(guestDb, "groups", groupId, "products")));
  });

  it("US-01 AC06/US-09 AC01: rejects broad group queries and permits the owner's filtered query", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();
    const otherDb = testEnvironment.authenticatedContext(`${ownerUid}-other`).firestore();
    const owned = await getDocs(query(collection(ownerDb, "groups"), where("ownerUid", "==", ownerUid)));
    expect(owned.docs.map((snapshot) => snapshot.id)).toContain(groupId);
    expect(owned.docs.every((snapshot) => snapshot.data().ownerUid === ownerUid)).toBe(true);
    await assertFails(getDocs(collection(ownerDb, "groups")));
    await assertFails(getDocs(query(collection(otherDb, "groups"), where("ownerUid", "==", ownerUid))));
  });

  it("US-03 AC07/US-04 AC06: rejects edits, deletions and deadline changes after publish", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    const db = testEnvironment.authenticatedContext(ownerUid).firestore();
    const groupRef = doc(db, "groups", groupId);
    const productRef = doc(groupRef, "products", "product-1");
    const variantRef = doc(productRef, "variants", "variant-1");
    const before = (await getDoc(groupRef)).data();
    const edit = writeBatch(db);
    edit.update(groupRef, { updatedAt: serverTimestamp() });
    edit.update(variantRef, { price: 1, updatedAt: serverTimestamp() });
    await assertFails(edit.commit());
    // Each write also refreshes the group, so only the draft check can reject it.
    const times = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    const variant = { name: "小杯", price: 1, ...times };
    for (const change of [
      (batch: WriteBatch) => batch.update(productRef, { name: "綠茶", updatedAt: serverTimestamp() }),
      (batch: WriteBatch) => batch.update(productRef, { imageUrl: "https://example.test/new.jpg", updatedAt: serverTimestamp() }),
      (batch: WriteBatch) => batch.set(doc(groupRef, "products", "product-2"), { name: "綠茶", description: "", imageUrl: "", ...times }),
      (batch: WriteBatch) => batch.set(doc(productRef, "variants", "variant-2"), variant),
      (batch: WriteBatch) => batch.delete(variantRef),
      (batch: WriteBatch) => batch.delete(productRef),
    ]) {
      const batch = writeBatch(db);
      batch.update(groupRef, { updatedAt: serverTimestamp() });
      change(batch);
      await assertFails(batch.commit());
    }
    const allowed = writeBatch(db);
    allowed.update(groupRef, { updatedAt: serverTimestamp() });
    await assertSucceeds(allowed.commit());
    await assertFails(updateDoc(groupRef, { deadline: Timestamp.fromMillis(Date.now() + 120_000), updatedAt: serverTimestamp() }));
    expect((await getDoc(variantRef)).data()?.price).toBe(80);
    expect((await getDoc(productRef)).data()?.name).toBe("紅茶");
    expect((await getDoc(groupRef)).data()?.deadline.toMillis()).toBe(before?.deadline.toMillis());
  });

  it("US-04 AC06: accepts a price list only while publishing and never changes it afterwards", async () => {
    const deadline = Timestamp.fromMillis(Date.now() + 60_000);
    const priceList = { "product-1": { name: "紅茶", variants: { "variant-1": { name: "大杯", price: 80 } } } };
    const db = testEnvironment.authenticatedContext(ownerUid).firestore();
    const groupRef = doc(db, "groups", groupId);
    const publicRef = doc(db, "publicGroups", groupId);
    const write = (change: (batch: WriteBatch) => void) => {
      const batch = writeBatch(db);
      change(batch);
      return batch.commit();
    };
    const publish = (value: unknown) => write((batch) => {
      batch.update(groupRef, { status: "open", updatedAt: serverTimestamp() });
      batch.set(publicRef, { ...publicGroupData("open", deadline), updatedAt: serverTimestamp(), priceList: value });
    });
    const rejectsChanges = async () => {
      for (const change of [{ priceList: {} }, { priceList: deleteField() }, { "priceList.product-1.variants.variant-1.price": 1 }]) {
        await assertFails(write((batch) => {
          batch.update(groupRef, { updatedAt: serverTimestamp() });
          batch.update(publicRef, { ...change, updatedAt: serverTimestamp() });
        }));
      }
    };

    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "groups", groupId), groupData("draft", deadline));
    });
    for (const value of [null, "紅茶", 80, [priceList]]) await assertFails(publish(value));
    await assertSucceeds(publish(priceList));
    await rejectsChanges();
    for (const status of ["closed", "ordered"]) {
      await assertSucceeds(write((batch) => {
        batch.update(groupRef, { status, updatedAt: serverTimestamp(), ...(status === "ordered" ? { orderedAt: serverTimestamp() } : {}) });
        batch.update(publicRef, { status, updatedAt: serverTimestamp() });
      }));
      await rejectsChanges();
    }
    expect((await getDoc(publicRef)).data()?.priceList).toEqual(priceList);

    // A group published before price lists existed cannot get one later, which would allow new prices.
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "publicGroups", groupId), { priceList: deleteField() });
    });
    await assertFails(write((batch) => {
      batch.update(groupRef, { updatedAt: serverTimestamp() });
      batch.update(publicRef, { priceList, updatedAt: serverTimestamp() });
    }));
  });

  it("US-10 AC02/AC06 and US-12 AC01/AC02: requires atomic close and ordered transitions", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    const db = testEnvironment.authenticatedContext(ownerUid).firestore();
    const groupRef = doc(db, "groups", groupId);
    const publicRef = doc(db, "publicGroups", groupId);
    const earlyOrdered = writeBatch(db);
    earlyOrdered.update(groupRef, { status: "ordered", orderEta: "下週三", orderedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    earlyOrdered.update(publicRef, { status: "ordered", orderEta: "下週三", updatedAt: serverTimestamp() });
    await assertFails(earlyOrdered.commit());
    expect((await getDoc(groupRef)).data()?.status).toBe("open");
    await assertFails(updateDoc(groupRef, { status: "closed", updatedAt: serverTimestamp() }));
    const close = writeBatch(db);
    close.update(groupRef, { status: "closed", updatedAt: serverTimestamp() });
    close.update(publicRef, { status: "closed", updatedAt: serverTimestamp() });
    await assertSucceeds(close.commit());
    expect((await getDoc(groupRef)).data()?.status).toBe("closed");
    expect((await getDoc(publicRef)).data()?.status).toBe("closed");
    const reopen = writeBatch(db);
    reopen.update(groupRef, { status: "open", updatedAt: serverTimestamp() });
    reopen.update(publicRef, { status: "open", updatedAt: serverTimestamp() });
    await assertFails(reopen.commit());
    const progress = { status: "ordered", orderEta: "下週三", progressMessage: "店家確認", updatedAt: serverTimestamp() };
    const ordered = writeBatch(db);
    ordered.update(groupRef, { ...progress, orderedAt: serverTimestamp() });
    ordered.update(publicRef, progress);
    await assertSucceeds(ordered.commit());
    const privateData = (await getDoc(groupRef)).data();
    expect(privateData).toMatchObject({ status: "ordered", orderEta: "下週三", progressMessage: "店家確認" });
    expect(privateData?.orderedAt.toMillis()).toBe(privateData?.updatedAt.toMillis());
    expect((await getDoc(publicRef)).data()).toMatchObject({ status: "ordered", orderEta: "下週三", progressMessage: "店家確認" });
    // An unpaired progress write fails; retry with both mirrors preserves the original ordered event.
    await assertFails(updateDoc(groupRef, { progressMessage: "未同步", updatedAt: serverTimestamp() }));
    expect((await getDoc(groupRef)).data()?.progressMessage).toBe("店家確認");
    const retry = writeBatch(db);
    retry.update(groupRef, { progressMessage: "可取貨", updatedAt: serverTimestamp() });
    retry.update(publicRef, { progressMessage: "可取貨", updatedAt: serverTimestamp() });
    await assertSucceeds(retry.commit());
    const updated = (await getDoc(groupRef)).data();
    expect(updated).toMatchObject({ status: "ordered", progressMessage: "可取貨" });
    expect(updated?.orderedAt.toMillis()).toBe(privateData?.orderedAt.toMillis());
  });

  it("US-10 AC01: evaluates the project's rule comparison at the emulator's exact request time", async () => {
    const orderWindow = rules.match(/function isRegistrationOpen\(groupId\) \{([^}]+)\}/)?.[1];
    const comparison = orderWindow?.match(/(request\.time\s*[<>=!]+\s*)get\(groupPath\(groupId\)\)\.data\.deadline/)?.[1];
    if (!comparison) throw new Error("The order-window comparison in firestore.rules could not be located.");

    // serverTimestamp() resolves to request.time for this write. Only the
    // comparator's deadline input changes in the test-only document path.
    const probeRules = rules.replace("match /databases/{database}/documents {", `$&
      match /deadlineProbes/{probeOwner}/cases/{testCase} {
        allow create: if request.auth.uid == probeOwner
          && request.resource.data.serverTime == request.time
          && (${comparison}(request.resource.data.serverTime
            + duration.value(request.resource.data.deadlineOffsetMs, 'ms')))
            == request.resource.data.expectedOpen;
        allow read, delete: if request.auth.uid == probeOwner;
      }
    `);
    const probe = await initializeTestEnvironment({ projectId, firestore: { rules: probeRules } });
    const db = probe.authenticatedContext(ownerUid).firestore();
    const cases = collection(db, "deadlineProbes", ownerUid, "cases");
    const documents = [];
    try {
      for (const [deadlineOffsetMs, expectedOpen] of [[1_000, true], [1, true], [0, false], [-1, false], [-1_000, false]] as const) {
        const record = doc(cases, String(deadlineOffsetMs));
        documents.push(record);
        const fields = { serverTime: serverTimestamp(), deadlineOffsetMs };
        await assertFails(setDoc(record, { ...fields, expectedOpen: !expectedOpen }));
        await assertSucceeds(setDoc(record, { ...fields, expectedOpen }));
        expect((await getDoc(record)).data()).toMatchObject({ deadlineOffsetMs, expectedOpen });
      }
    } finally {
      try {
        for (const record of documents) await deleteDoc(record);
      } finally {
        await probe.cleanup();
        const restored = await initializeTestEnvironment({ projectId, firestore: { rules } });
        await restored.cleanup();
      }
    }
  });

  it("lets only the owner delete a draft and never a published group", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "groups", groupId), groupData("draft", Timestamp.fromMillis(Date.now() + 60_000)));
    });
    const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();
    const otherDb = testEnvironment.authenticatedContext(`${ownerUid}-other`).firestore();
    await assertFails(deleteDoc(doc(testEnvironment.unauthenticatedContext().firestore(), "groups", groupId)));
    await assertFails(deleteDoc(doc(otherDb, "groups", groupId)));
    await assertFails(updateDoc(doc(ownerDb, "groups", groupId), { hidden: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(doc(ownerDb, "groups", groupId)));

    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    for (const status of ["open", "closed", "ordered"]) {
      await testEnvironment.withSecurityRulesDisabled(async (context) => {
        await updateDoc(doc(context.firestore(), "groups", groupId), { status });
      });
      await assertFails(deleteDoc(doc(ownerDb, "groups", groupId)));
    }
  });

  it("lets only the owner hide a published group, and a hidden group can still close", async () => {
    await seedPublishedGroup(Timestamp.fromMillis(Date.now() + 60_000));
    const ownerDb = testEnvironment.authenticatedContext(ownerUid).firestore();
    const otherDb = testEnvironment.authenticatedContext(`${ownerUid}-other`).firestore();
    const groupRef = doc(ownerDb, "groups", groupId);
    await assertFails(updateDoc(doc(otherDb, "groups", groupId), { hidden: true, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(groupRef, { hidden: "yes", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(groupRef, { hidden: true, name: "改名", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(groupRef, { hidden: true, status: "closed", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(groupRef, { hidden: true, updatedAt: serverTimestamp() }));
    const close = writeBatch(ownerDb);
    close.update(groupRef, { status: "closed", updatedAt: serverTimestamp() });
    close.update(doc(ownerDb, "publicGroups", groupId), { status: "closed", updatedAt: serverTimestamp() });
    await assertSucceeds(close.commit());
    await assertSucceeds(updateDoc(groupRef, { hidden: false, updatedAt: serverTimestamp() }));
  });
});
