import { Timestamp, collection, doc, getDoc, runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { descending, execute, field } from "firebase/firestore/pipelines";
import { createPriceList, getEffectiveGroupStatus, type Group, type Product, type PublicGroup } from "@/lib/group-buy-domain";
import { parseGroup, parsePublicGroup, requireDb, timestampValue } from "./firestore";
import { deleteProduct, listProducts } from "./products";

export interface GroupInput {
  name: string;
  description: string;
  deadline: Date;
  pickupInfo: string;
  contactInfo: string;
}

export async function createDraftGroup(ownerUid: string): Promise<string> {
  const firestore = requireDb();
  const groupRef = doc(collection(firestore, "groups"));
  const deadline = Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await setDoc(groupRef, {
    ownerUid,
    name: "",
    description: "",
    deadline,
    pickupInfo: "",
    contactInfo: "",
    status: "draft",
    orderEta: "",
    progressMessage: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return groupRef.id;
}

export async function listOwnedGroups(ownerUid: string): Promise<Group[]> {
  const firestore = requireDb();
  const pipeline = firestore.pipeline()
    .collection("groups")
    .where(field("ownerUid").equal(ownerUid))
    .sort(descending("updatedAt"));
  const result = await execute(pipeline);
  return result.results.map((entry) => {
    if (!entry.id) throw new Error("Firestore 團購查詢回傳無效資料。");
    return parseGroup(entry.id, entry.data());
  });
}

export async function getOwnedGroup(groupId: string, ownerUid: string): Promise<Group> {
  const snapshot = await getDoc(doc(requireDb(), "groups", groupId));
  if (!snapshot.exists()) throw new Error("找不到這個團購。");
  const group = parseGroup(snapshot.id, snapshot.data());
  if (group.ownerUid !== ownerUid) throw new Error("你沒有管理這個團購的權限。");
  return group;
}

export async function getPublicGroup(groupId: string): Promise<PublicGroup> {
  const snapshot = await getDoc(doc(requireDb(), "publicGroups", groupId));
  if (!snapshot.exists()) throw new Error("找不到已發布的團購。");
  return parsePublicGroup(snapshot.id, snapshot.data());
}

/** A published group with its products, as members see it. */
export async function getPublicGroupWithProducts(groupId: string): Promise<{ group: PublicGroup; products: Product[] }> {
  const group = await getPublicGroup(groupId);
  return { group, products: await listProducts(groupId, group.priceList) };
}

export async function saveGroupInput(
  groupId: string,
  ownerUid: string,
  input: GroupInput,
): Promise<void> {
  const firestore = requireDb();
  if (!Number.isFinite(input.deadline.getTime())) throw new Error("請輸入有效的截止時間。");
  const group = await getOwnedGroup(groupId, ownerUid);
  if (group.status === "draft" && input.deadline.getTime() <= Date.now()) {
    throw new Error("截止時間必須晚於現在。");
  }
  const values = {
    name: input.name.trim(),
    description: input.description.trim(),
    deadline: Timestamp.fromDate(input.deadline),
    pickupInfo: input.pickupInfo.trim(),
    contactInfo: input.contactInfo.trim(),
    updatedAt: serverTimestamp(),
  };
  if (group.status === "draft") {
    await setDoc(doc(firestore, "groups", groupId), values, { merge: true });
    return;
  }
  if (group.status === "open" || group.status === "closed" || group.status === "ordered") {
    if (values.name !== group.name || values.deadline.toMillis() !== group.deadline.toMillis()) {
      throw new Error("發布後不能修改團購名稱或截止時間。");
    }
    const batch = writeBatch(firestore);
    batch.update(doc(firestore, "groups", groupId), {
      description: values.description,
      pickupInfo: values.pickupInfo,
      contactInfo: values.contactInfo,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(firestore, "publicGroups", groupId), {
      description: values.description,
      pickupInfo: values.pickupInfo,
      contactInfo: values.contactInfo,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  }
}

export async function publishGroup(groupId: string, ownerUid: string): Promise<void> {
  const firestore = requireDb();
  const privateRef = doc(firestore, "groups", groupId);
  const publicRef = doc(firestore, "publicGroups", groupId);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const group = await getOwnedGroup(groupId, ownerUid);
    const products = await listProducts(groupId);
    const confirmedGroup = await getOwnedGroup(groupId, ownerUid);
    if (group.updatedAt.toMillis() !== confirmedGroup.updatedAt.toMillis()) continue;
    if (confirmedGroup.status !== "draft") {
      if (confirmedGroup.status === "open") return;
      throw new Error("此團購已結單，不能重新開放。");
    }
    if (
      !confirmedGroup.name.trim() ||
      !confirmedGroup.description.trim() ||
      !confirmedGroup.pickupInfo.trim() ||
      !confirmedGroup.contactInfo.trim()
    ) {
      throw new Error("發布前請填寫團購名稱、說明、取貨方式及聯絡資訊。");
    }
    if (confirmedGroup.deadline.toMillis() <= Date.now()) {
      throw new Error("截止時間必須晚於現在。");
    }
    if (!products.length || products.some((product) => product.variants.length === 0)) {
      throw new Error("至少需要一項商品，且每項商品都要有規格。");
    }
    const priceList = createPriceList(products);

    const published = await runTransaction(firestore, async (transaction) => {
      const current = await transaction.get(privateRef);
      if (!current.exists() || current.data().ownerUid !== ownerUid) {
        throw new Error("你沒有管理這個團購的權限。");
      }
      if (current.data().status === "open") return true;
      if (current.data().status !== "draft") throw new Error("此團購狀態已變更，請重新載入。");
      if (
        timestampValue(current.data(), "updatedAt").toMillis() !==
        confirmedGroup.updatedAt.toMillis()
      ) {
        return false;
      }
      if (timestampValue(current.data(), "deadline").toMillis() <= Date.now()) {
        throw new Error("截止時間必須晚於現在。");
      }
      transaction.update(privateRef, { status: "open", updatedAt: serverTimestamp() });
      transaction.set(publicRef, {
        name: confirmedGroup.name,
        description: confirmedGroup.description,
        deadline: confirmedGroup.deadline,
        pickupInfo: confirmedGroup.pickupInfo,
        contactInfo: confirmedGroup.contactInfo,
        status: "open",
        orderEta: "",
        progressMessage: "",
        priceList,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
    if (published) return;
  }
  throw new Error("團購內容正在更新，請重新載入後再發布。");
}

export async function updatePublicDetails(
  groupId: string,
  ownerUid: string,
  input: Pick<GroupInput, "description" | "pickupInfo" | "contactInfo">,
): Promise<void> {
  const firestore = requireDb();
  const group = await getOwnedGroup(groupId, ownerUid);
  if (group.status === "draft") throw new Error("草稿請使用完整團購表單儲存。");
  const details = {
    description: input.description.trim(),
    pickupInfo: input.pickupInfo.trim(),
    contactInfo: input.contactInfo.trim(),
  };
  if (Object.values(details).includes("")) throw new Error("團購說明、取貨方式及聯絡資訊不可空白。");
  const batch = writeBatch(firestore);
  batch.update(doc(firestore, "groups", groupId), {
    ...details,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(firestore, "publicGroups", groupId), {
    ...details,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function closeGroup(groupId: string, ownerUid: string): Promise<void> {
  const firestore = requireDb();
  const privateRef = doc(firestore, "groups", groupId);
  const publicRef = doc(firestore, "publicGroups", groupId);
  await runTransaction(firestore, async (transaction) => {
    const [privateSnapshot, publicSnapshot] = await Promise.all([
      transaction.get(privateRef),
      transaction.get(publicRef),
    ]);
    if (!privateSnapshot.exists() || privateSnapshot.data().ownerUid !== ownerUid) {
      throw new Error("你沒有管理這個團購的權限。");
    }
    if (!publicSnapshot.exists()) throw new Error("找不到公開團購資料。");
    if (privateSnapshot.data().status === "closed" || privateSnapshot.data().status === "ordered") return;
    if (privateSnapshot.data().status !== "open") throw new Error("只有已發布團購可以結單。");
    transaction.update(privateRef, { status: "closed", updatedAt: serverTimestamp() });
    transaction.update(publicRef, { status: "closed", updatedAt: serverTimestamp() });
  });
}

export async function markGroupOrdered(
  groupId: string,
  ownerUid: string,
  orderEta: string,
  progressMessage: string,
): Promise<void> {
  const firestore = requireDb();
  // A group that reached its deadline is still stored as "open". Rules allow one
  // status step per write, so close it before marking it ordered.
  const group = await getOwnedGroup(groupId, ownerUid);
  if (group.status === "open" && getEffectiveGroupStatus(group) === "closed") await closeGroup(groupId, ownerUid);
  const privateRef = doc(firestore, "groups", groupId);
  const publicRef = doc(firestore, "publicGroups", groupId);
  await runTransaction(firestore, async (transaction) => {
    const [privateSnapshot, publicSnapshot] = await Promise.all([
      transaction.get(privateRef),
      transaction.get(publicRef),
    ]);
    if (!privateSnapshot.exists() || privateSnapshot.data().ownerUid !== ownerUid) {
      throw new Error("你沒有管理這個團購的權限。");
    }
    if (!publicSnapshot.exists()) throw new Error("找不到公開團購資料。");
    if (privateSnapshot.data().status === "ordered") {
      transaction.update(privateRef, {
        orderEta: orderEta.trim(),
        progressMessage: progressMessage.trim(),
        updatedAt: serverTimestamp(),
      });
      transaction.update(publicRef, {
        orderEta: orderEta.trim(),
        progressMessage: progressMessage.trim(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    if (privateSnapshot.data().status !== "closed") throw new Error("請先結單，再標記已向店家下單。");
    transaction.update(privateRef, {
      status: "ordered",
      orderEta: orderEta.trim(),
      progressMessage: progressMessage.trim(),
      orderedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    transaction.update(publicRef, {
      status: "ordered",
      orderEta: orderEta.trim(),
      progressMessage: progressMessage.trim(),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function setGroupHidden(groupId: string, ownerUid: string, hidden: boolean): Promise<void> {
  const group = await getOwnedGroup(groupId, ownerUid);
  if (group.status === "draft") throw new Error("草稿可以直接刪除，不需要隱藏。");
  await updateDoc(doc(requireDb(), "groups", groupId), { hidden, updatedAt: serverTimestamp() });
}

export async function removeDraftGroup(groupId: string, ownerUid: string): Promise<void> {
  const firestore = requireDb();
  const groupRef = doc(firestore, "groups", groupId);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const draft = await getOwnedGroup(groupId, ownerUid);
    if (draft.status !== "draft") throw new Error("已發布的團購不能刪除，可以改為隱藏。");
    // Products go first because their rules need the parent draft to exist.
    for (const product of await listProducts(groupId)) await deleteProduct(groupId, ownerUid, product);
    const emptied = await getOwnedGroup(groupId, ownerUid);
    if ((await listProducts(groupId)).length > 0) continue;
    const deleted = await runTransaction(firestore, async (transaction) => {
      const current = await transaction.get(groupRef);
      if (!current.exists()) return true;
      if (current.data().status !== "draft") throw new Error("已發布的團購不能刪除，可以改為隱藏。");
      // A product added from another tab changes updatedAt and must not be orphaned.
      if (timestampValue(current.data(), "updatedAt").toMillis() !== emptied.updatedAt.toMillis()) return false;
      transaction.delete(groupRef);
      return true;
    });
    if (deleted) return;
  }
  throw new Error("草稿正在更新，請重新載入後再刪除。");
}
