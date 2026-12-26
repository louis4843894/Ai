import { expect, test, type Locator, type Page } from "@playwright/test";
import { toTaiwanDateTimeInput } from "../../lib/group-buy-domain";
import { registerOrganizer } from "./organizer-fixture";

async function makePhoto(page: Page, type: "image/png" | "image/webp" | "image/jpeg", color: string, noisy = false) {
  const data = await page.evaluate(({ type, color, noisy }) => {
    const canvas = document.createElement("canvas");
    canvas.width = noisy ? 800 : 1600;
    canvas.height = noisy ? 800 : 1000;
    const context = canvas.getContext("2d")!;
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (noisy) {
      // Noise barely compresses, so this exercises the smallest fallback size.
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      for (let index = 0; index < pixels.data.length; index += 1) if (index % 4 !== 3) pixels.data[index] = Math.random() * 256;
      context.putImageData(pixels, 0, 0);
    }
    return canvas.toDataURL(type, 0.9).split(",")[1];
  }, { type, color, noisy });
  return { name: `sample.${type.split("/")[1]}`, mimeType: type, buffer: Buffer.from(data, "base64") };
}

/** Returns the stored image after checking its format, size limit, dimensions and center pixel. */
async function checkPhoto(image: Locator, size: [number, number], color?: [number, number, number]) {
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual(size);
  const { src, pixel } = await image.evaluate((img: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(img, 0, 0);
    return { src: img.src, pixel: [...context.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data] };
  });
  expect(src).toMatch(/^data:image\/jpeg;base64,/);
  expect(src.length).toBeLessThanOrEqual(300_000);
  // JPEG may shift each channel slightly.
  color?.forEach((value, channel) => expect(Math.abs(pixel[channel] - value)).toBeLessThanOrEqual(4));
  return src;
}

test("US-03 AC01: persist, reload, replace and remove a draft image, then show it to a guest", async ({ page, browser }) => {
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
  const upload = page.getByLabel("上傳商品圖片（JPEG／PNG／WebP，5 MB 以內）");
  const preview = page.getByRole("img", { name: "商品圖片預覽" });
  const stored = page.getByText("商品已儲存。", { exact: true });
  const edit = () => product.getByRole("button", { name: "編輯", exact: true }).click();
  const save = async () => {
    await page.getByRole("button", { name: "儲存商品" }).click();
    await expect(stored).toBeVisible();
    await expect(preview).toHaveCount(0);
    await page.reload();
  };

  await page.getByLabel("商品名稱 *").fill("圖片商品");
  await page.getByLabel("售價（元）").fill("75");
  await upload.setInputFiles(await makePhoto(page, "image/png", "rgb(0, 128, 0)"));
  await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1600);
  await save();
  const green = await checkPhoto(image, [800, 500], [0, 128, 0]);

  // Editing another field keeps the photo.
  await edit();
  await expect(preview).toHaveAttribute("src", green);
  await page.getByLabel("售價（元）").fill("80");
  await save();
  expect(await checkPhoto(image, [800, 500])).toBe(green);

  await edit();
  await upload.setInputFiles(await makePhoto(page, "image/webp", "rgb(0, 0, 255)"));
  await save();
  await checkPhoto(image, [800, 500], [0, 0, 255]);

  await edit();
  await page.getByRole("button", { name: "移除圖片" }).click();
  await save();
  await expect(product).toBeVisible();
  await expect(image).toHaveCount(0);

  await edit();
  await upload.setInputFiles(await makePhoto(page, "image/jpeg", "white", true));
  await save();
  const final = await checkPhoto(image, [480, 480]);

  await page.getByRole("button", { name: "發布團購" }).click();
  await expect(page.getByText("團購已發布，分享連結可以開始收單。", { exact: true })).toBeVisible();
  await expect(upload).toHaveCount(0);
  const guest = await browser.newPage();
  try {
    await guest.goto(page.url().replace("/groups/", "/g/"));
    expect(await checkPhoto(guest.getByRole("img", { name: "圖片商品" }), [480, 480])).toBe(final);
  } finally {
    await guest.close();
  }
});
