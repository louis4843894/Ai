"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Robot } from "./robot";

interface Message {
  role: "user" | "assistant";
  content: string;
}

export function SupportChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, busy]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = question.trim();
    if (!content || busy) return;
    const next: Message[] = [...messages, { role: "user", content }];
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-10) }),
      });
      const data = await response.json() as { reply?: string; error?: string };
      if (!response.ok || !data.reply) {
        setError(data.error ?? "AI 客服暫時無法使用，請稍後再試。");
        return;
      }
      setMessages([...next, { role: "assistant", content: data.reply }]);
      setQuestion("");
    } catch {
      setError("連線失敗，請確認網路後再試。");
    } finally {
      setBusy(false);
      // The disabled submit button drops focus, which would also break Escape.
      input.current?.focus();
    }
  }

  if (!open) {
    return (
      <button type="button" className="robot-button" aria-label="AI 客服" title="AI 客服" onClick={() => setOpen(true)}>
        <Robot className="h-12 w-12" />
      </button>
    );
  }

  return (
    <section
      aria-label="AI 客服"
      className="fixed bottom-4 right-4 z-40 flex max-h-[min(34rem,calc(100dvh-2rem))] w-[min(23rem,calc(100vw-2rem))] flex-col rounded-2xl border border-slate-200 bg-white shadow-xl"
      onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
    >
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="flex items-center gap-2 font-bold"><Robot className="h-9 w-9" />AI 客服</h2>
        <button type="button" className="icon-button" aria-label="關閉客服" title="關閉" onClick={() => setOpen(false)}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" focusable="false">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div ref={log} role="log" aria-live="polite" className="min-h-40 flex-1 space-y-3 overflow-y-auto p-4 text-sm leading-6">
        <p className="rounded-xl bg-slate-50 p-3">你好，可以問我怎麼開團、下單、改單或取消。我看不到訂單資料，請不要輸入個人資料或管理連結。</p>
        {messages.map((message, index) => (
          <p key={index} className={`whitespace-pre-wrap break-words rounded-xl p-3 ${message.role === "user" ? "ml-8 bg-emerald-50" : "mr-8 bg-slate-50"}`}>
            <span className="sr-only">{message.role === "user" ? "你：" : "AI 客服："}</span>{message.content}
          </p>
        ))}
        {busy && <p className="text-slate-600">AI 客服正在回覆…</p>}
      </div>
      <form className="border-t border-slate-200 p-3" onSubmit={send}>
        {error && <p role="status" className="notice-error mb-2">{error}</p>}
        <label htmlFor="support-question" className="sr-only">輸入客服問題</label>
        <div className="flex gap-2">
          <input ref={input} id="support-question" maxLength={500} autoComplete="off" placeholder="例如：怎麼取消訂單？" value={question} onChange={(event) => setQuestion(event.target.value)} />
          <button type="submit" className="button-primary shrink-0" disabled={busy || !question.trim()}>送出</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">回答由 AI 產生，可能有誤。</p>
      </form>
    </section>
  );
}
