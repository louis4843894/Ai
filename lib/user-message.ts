// Firebase errors may contain a request URL, private document paths or raw
// service responses. Translate known codes and never display their payloads.
export function userMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== "object") return fallback;
  if ("code" in error) {
    switch (error.code) {
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "已取消 Google 登入，可以再試一次。";
      case "auth/popup-blocked":
        return "瀏覽器已封鎖登入視窗，請允許彈出視窗後再試。";
      case "auth/unauthorized-domain":
        return "這個網址尚未獲准使用 Google 登入，請改用已授權的網站網址。";
      case "auth/auth-domain-config-required":
        return "網站缺少 Firebase 登入網域，請聯絡管理者。";
      case "auth/operation-not-allowed":
        return "這個網站尚未啟用此登入方式，請聯絡管理者。";
      case "auth/network-request-failed":
      case "unavailable":
      case "storage/retry-limit-exceeded":
        return "連線失敗，請確認網路後再試。";
      case "auth/invalid-credential":
      case "auth/user-not-found":
      case "auth/invalid-email":
      case "auth/wrong-password":
        return "電子郵件或密碼不正確，請重新輸入。";
      case "auth/email-already-in-use":
        return "這個電子郵件已註冊，請改用登入。";
      case "auth/too-many-requests":
        return "嘗試次數過多，請稍後再試。";
      case "storage/unauthorized":
      case "storage/unauthenticated":
        return "無法存取圖片，請確認登入狀態及草稿權限。";
      case "permission-denied":
        return "無法存取或儲存資料，請確認權限、輸入內容及團購狀態。";
      default:
        return fallback;
    }
  }
  if (!(error instanceof Error) || error.name !== "Error") return fallback;
  // Preserve localized validation feedback, but suppress unexpected technical details.
  if (!/[\u4e00-\u9fff]/.test(error.message) || /https?:|\/orders\/|\b[a-f0-9]{32}\b|bearer\s/i.test(error.message)) return fallback;
  return error.message;
}
