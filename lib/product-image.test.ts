import { expect, it } from "vitest";
import { checkProductImage } from "./product-image";

it("US-03 AC05: accepts JPEG, PNG and WebP up to exactly 5 MB and explains every rejection", () => {
  const limit = 5 * 1024 * 1024;
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    expect(() => checkProductImage({ type, size: 1 })).not.toThrow();
    expect(() => checkProductImage({ type, size: limit })).not.toThrow();
    expect(() => checkProductImage({ type, size: limit + 1 })).toThrow("圖片大小不可超過 5 MB。");
    expect(() => checkProductImage({ type, size: 0 })).toThrow("圖片檔案不可為空白。");
  }
  for (const type of ["image/gif", "image/svg+xml", "text/plain", ""]) {
    expect(() => checkProductImage({ type, size: 1 })).toThrow("圖片僅支援 JPEG、PNG 或 WebP。");
  }
});
