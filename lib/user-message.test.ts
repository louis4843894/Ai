import { expect, it } from "vitest";
import { userMessage } from "./user-message";

it("US-01 AC04: explains blocked Google popups and configuration failures without raw service details", () => {
  const message = (code: string) => userMessage({ code, message: "private upstream response" }, "登入失敗。");
  expect(message("auth/popup-blocked")).toBe("瀏覽器已封鎖登入視窗，請允許彈出視窗後再試。");
  expect(message("auth/unauthorized-domain")).toBe("這個網址尚未獲准使用 Google 登入，請改用已授權的網站網址。");
  expect(message("auth/operation-not-allowed")).toBe("這個網站尚未啟用此登入方式，請聯絡管理者。");
  expect(message("auth/unknown")).toBe("登入失敗。");
  expect(message("auth/user-not-found")).toBe(message("auth/wrong-password"));
});

it("US-03 AC06 / US-07: preserves validation guidance and hides paths, URLs and provider errors", () => {
  const fallback = "操作失敗。";
  const validation = "請填寫商品名稱。";
  expect(userMessage(new Error(validation), fallback)).toBe(validation);
  for (const error of [
    new Error("請求 /orders/demo/private failed"),
    new Error("圖片位置 https://example.invalid/file"),
    new Error("回應 " + "a".repeat(32)),
    Object.assign(new Error("機密回應"), { name: "FirebaseError" }),
    new TypeError("網路錯誤"),
    null,
  ]) expect(userMessage(error, fallback)).toBe(fallback);
});
