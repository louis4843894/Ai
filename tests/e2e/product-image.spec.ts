import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { toTaiwanDateTimeInput } from "../../lib/group-buy-domain";
import { registerOrganizer } from "./organizer-fixture";

const commit = (url: URL) => url.origin === "http://127.0.0.1:8080"
  && url.pathname === "/v1/projects/demo-group-buy/databases/group-buy/documents:commit";
const storagePath = "127.0.0.1:9199/v0/b/demo-group-buy.appspot.com/o/group-images%2F";

// Storage's SDK constructs HTTP download URLs locally. Change only the scheme of
// this field on the wire. Firestore still authorizes and commits the real writes.
async function persistHttpsPhoto(route: Route) {
  const request = route.request();
  if (request.method() !== "POST") return route.continue();
  type Write = { update?: { fields: { imageUrl?: { stringValue: string } } } };
  const body: { writes: Write[] } = request.postDataJSON();
  for (const write of body.writes) {
    const field = write.update?.fields?.imageUrl;
    if (field?.stringValue.startsWith(`http://${storagePath}`)) {
      field.stringValue = field.stringValue.replace(/^http:/, "https:");
    }
  }
  await route.continue({ postData: JSON.stringify(body) });
}

async function connectPhotoReads(page: Page) {
  await page.route((url) => url.href.startsWith(`https://${storagePath}`) && url.searchParams.get("alt") === "media", async (route) => {
    const url = route.request().url().replace(/^https:/, "http:");
    await route.fulfill({ response: await route.fetch({ url, maxRedirects: 0 }) });
  });
}

async function makePhoto(page: Page, width: number) {
  const data = await page.evaluate((width) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = 4;
    const context = canvas.getContext("2d")!;
    context.fillStyle = width === 4 ? "green" : "blue";
    context.fillRect(0, 0, width, 4);
    return canvas.toDataURL().split(",")[1];
  }, width);
  return { name: `sample-${width}.png`, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

async function checkPhoto(image: Locator, width: number, bytes: Buffer) {
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(width);
  const src = await image.getAttribute("src");
  if (!src?.startsWith(`https://${storagePath}`)) throw new Error("Expected a local Storage photo.");
  const download = await fetch(src.replace(/^https:/, "http:"), { redirect: "error" });
  expect(download.status).toBe(200);
  expect(Buffer.from(await download.arrayBuffer()).equals(bytes)).toBe(true);
  return src;
}

test("US-03 AC01: persist, reload and replace a draft image, then show the uploaded bytes to a guest", async ({ page, browser }) => {
  if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" || process.env.FIREBASE_STORAGE_EMULATOR_HOST !== "127.0.0.1:9199") {
    throw new Error("Run this test with the local Firestore and Storage Emulators.");
  }
  await connectPhotoReads(page);
  await registerOrganizer(page, "圖片測試團長");
  await page.getByRole("button", { name: "＋ 建立團購" }).click();
  const tomorrow = Date.now() + 86_400_000;
  await page.getByLabel("團購名稱 *", { exact: true }).fill("圖片驗收");
  await page.getByLabel("團購說明 *", { exact: true }).fill("隔離圖片測試");
  await page.getByLabel("截止時間（台灣時間）*").fill(toTaiwanDateTimeInput({ toDate: () => new Date(tomorrow), toMillis: () => tomorrow }));
  await page.getByLabel("取貨方式 *", { exact: true }).fill("測試取貨站");
  await page.getByLabel("團長聯絡資訊 *", { exact: true }).fill("photos@example.test");
  await page.getByRole("button", { name: "儲存資料" }).click();
  await expect(page.getByText("團購資料已儲存。", { exact: true })).toBeVisible();

  const product = page.getByRole("article").filter({ hasText: "圖片商品" });
  const image = product.locator("img");
  const upload = page.getByLabel("或上傳圖片（JPEG／PNG／WebP，5 MB 以內）");
  const save = page.getByRole("button", { name: "儲存商品" });
  const stored = page.getByText("商品已儲存。", { exact: true });
  const first = await makePhoto(page, 4);
  const replacement = await makePhoto(page, 8);
  const waitForRemoval = () => page.waitForResponse((response) =>
    response.request().method() === "DELETE" && response.url().startsWith(`http://${storagePath}`));

  await page.route(commit, persistHttpsPhoto);
  await page.getByLabel("商品名稱 *").fill("圖片商品");
  await page.getByLabel("售價（元）").fill("75");
  await upload.setInputFiles(first);
  await save.click();
  await expect(stored).toBeVisible();
  await page.reload();
  const oldSrc = await checkPhoto(image, 4, first.buffer);

  // Preserve the raw HTTP URL once so the actual Rules reject the edit.
  await page.unroute(commit, persistHttpsPhoto);
  await product.getByRole("button", { name: "編輯", exact: true }).click();
  await upload.setInputFiles(replacement);
  const [metadata, discarded] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === "GET"
      && response.url().startsWith(`http://${storagePath}`)),
    waitForRemoval(),
    save.click(),
  ]);
  expect(metadata.ok()).toBe(true);
  expect(new URL(discarded.url()).pathname).toBe(new URL(metadata.url()).pathname);
  expect(discarded.ok()).toBe(true);
  expect(new URL(discarded.url()).pathname).not.toBe(new URL(oldSrc).pathname);
  await expect(page.locator("p.notice-error[role=alert]")).toBeVisible();
  await expect(upload).toHaveValue(/sample-8\.png$/);
  await page.reload();
  expect((await checkPhoto(image, 4, first.buffer)) === oldSrc).toBe(true);

  await page.route(commit, persistHttpsPhoto);
  await product.getByRole("button", { name: "編輯", exact: true }).click();
  await upload.setInputFiles(replacement);
  const [removed] = await Promise.all([waitForRemoval(), save.click()]);
  expect(removed.ok()).toBe(true);
  expect(new URL(removed.url()).pathname).toBe(new URL(oldSrc).pathname);
  await expect(stored).toBeVisible();
  await page.reload();
  const newSrc = await checkPhoto(image, 8, replacement.buffer);
  expect(new URL(newSrc).pathname).not.toBe(new URL(oldSrc).pathname);

  await page.unroute(commit, persistHttpsPhoto);
  await page.getByRole("button", { name: "發布團購" }).click();
  await expect(page.getByText("團購已發布，分享連結可以開始收單。", { exact: true })).toBeVisible();
  // Only publication grants anonymous reads. Before that a 403 can mask missing
  // objects. Query all three paths without download tokens under the same rules.
  for (const [url, status] of [[newSrc, 200], [oldSrc, 404], [discarded.url(), 404]] as const) {
    const publicRead = await fetch(`http://127.0.0.1:9199${new URL(url).pathname}?alt=media`, { redirect: "error" });
    expect(publicRead.status).toBe(status);
  }
  const guest = await browser.newPage();
  try {
    await connectPhotoReads(guest);
    await guest.goto(page.url().replace("/groups/", "/g/"));
    const publicImage = guest.getByRole("img", { name: "圖片商品" });
    expect((await checkPhoto(publicImage, 8, replacement.buffer)) === newSrc).toBe(true);
  } finally {
    await guest.close();
  }
});
