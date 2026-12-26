"use client";

import { ChangeEvent, useState } from "react";
import { auth } from "@/lib/firebase";
import { formatTwd } from "@/lib/group-buy-domain";
import type { ProductSuggestion } from "@/lib/ai/product-photo";

// Phone photos exceed serverless request limits, so shrink them before sending.
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Empty photo")), "image/jpeg", 0.85));
  } finally {
    bitmap.close();
  }
}

export function ProductPhotoAssist({ disabled, onApply }: { disabled: boolean; onApply: (suggestion: ProductSuggestion) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suggestion, setSuggestion] = useState<ProductSuggestion | null>(null);

  async function recognize(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setSuggestion(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("照片僅支援 JPEG、PNG 或 WebP。");
      return;
    }
    setBusy(true);
    try {
      let photo: Blob;
      try {
        photo = await shrinkPhoto(file);
      } catch {
        setError("無法讀取這張照片，請換一張。");
        return;
      }
      const token = await auth?.currentUser?.getIdToken();
      const response = await fetch("/api/product-photo", {
        method: "POST",
        headers: { "Content-Type": photo.type, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: photo,
      });
      const data = await response.json() as ProductSuggestion & { error?: string };
      if (!response.ok) setError(data.error ?? "AI 辨識失敗，請自行填寫。");
      else setSuggestion(data);
    } catch {
      setError("連線失敗，請確認網路後再試。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl bg-emerald-50 p-4">
      <div>
        <label htmlFor="product-photo-assist">用照片帶入商品資料（AI 辨識）</label>
        <input id="product-photo-assist" type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled || busy} onChange={(event) => void recognize(event)} />
        <p className="mt-2 text-xs text-slate-600">照片會傳送給 Google Gemini 辨識，本站不會儲存。請勿使用含個人資料的照片。</p>
      </div>
      {busy && <p role="status" className="text-sm">正在辨識照片…</p>}
      {error && <p role="status" className="notice-error">{error}</p>}
      {suggestion && (
        <div role="status" className="space-y-2 text-sm">
          <p><strong>{suggestion.name}</strong></p>
          <p>{suggestion.description || "沒有商品說明"}</p>
          <p>{suggestion.price === null ? "照片沒有標價，請自行填寫售價。" : `照片標價：${formatTwd(suggestion.price)}`}</p>
          <button type="button" className="button-secondary" disabled={disabled} onClick={() => { onApply(suggestion); setSuggestion(null); }}>套用到表單</button>
          <p className="text-xs text-slate-600">AI 可能看錯，儲存前請確認內容與價格。</p>
        </div>
      )}
    </div>
  );
}
