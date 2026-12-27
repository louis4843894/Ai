// Matches validProductImage() in firestore.rules.
const maxStoredLength = 300_000;
const maxUploadBytes = 5 * 1024 * 1024;

export function checkProductImage(file: Pick<File, "size" | "type">): void {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("圖片僅支援 JPEG、PNG 或 WebP。");
  if (file.size === 0) throw new Error("圖片檔案不可為空白。");
  if (file.size > maxUploadBytes) throw new Error("圖片大小不可超過 5 MB。");
}

/** Draws a photo on a white canvas whose longer side is at most maxSide pixels. */
export async function drawPhoto(file: File, maxSide: number): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

/** Shrinks an uploaded image to a JPEG data URL small enough to store with its product. */
export async function createProductImage(file: File): Promise<string> {
  checkProductImage(file);
  for (const [maxSide, quality] of [[800, 0.82], [800, 0.6], [480, 0.6]]) {
    let canvas: HTMLCanvasElement;
    try {
      canvas = await drawPhoto(file, maxSide);
    } catch (error) {
      throw new Error("無法讀取這張圖片，請換一張。", { cause: error });
    }
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.length <= maxStoredLength) return url;
  }
  throw new Error("圖片壓縮後仍然太大，請換一張。");
}
