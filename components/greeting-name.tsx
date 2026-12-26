"use client";

import { userMessage } from "@/lib/user-message";
import { FormEvent, useEffect, useRef, useState } from "react";
import { normalizeDisplayName } from "@/lib/profile-values";

interface GreetingNameProps {
  name: string;
  disabled: boolean;
  onSave: (name: string) => Promise<void>;
}

/** The greeting, with the name editable in place. */
export function GreetingName({ name, disabled, onSave }: GreetingNameProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const editing = draft !== null;
  const wasEditing = useRef(false);
  const editButton = useRef<HTMLButtonElement>(null);

  // The focused field disappears on close, so hand keyboard focus back to the button.
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  function close() {
    setDraft(null);
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = normalizeDisplayName(draft ?? "");
    if (!next) {
      setError("名稱不可空白。");
      return;
    }
    setError("");
    try {
      await onSave(next);
      close();
    } catch (error) {
      setError(userMessage(error, "名稱儲存失敗，請再試一次。"));
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-3">
        <h1 className="min-w-0 text-3xl font-bold break-words sm:text-4xl">你好，{name || "團長"}</h1>
        <button ref={editButton} type="button" className="button-secondary shrink-0" aria-label="修改名稱" disabled={disabled} onClick={() => setDraft(name)}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
          </svg>
          <span>修改<span className="max-sm:hidden">名稱</span></span>
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} onKeyDown={(event) => { if (event.key === "Escape" && !disabled) close(); }}>
      <label htmlFor="display-name">用戶名稱</label>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-full sm:max-w-sm sm:basis-56">
          <input id="display-name" autoFocus maxLength={50} autoComplete="nickname" disabled={disabled} value={draft} aria-invalid={error ? true : undefined} aria-describedby={error ? "display-name-error" : undefined} onChange={(event) => setDraft(event.target.value)} />
        </div>
        <button type="submit" className="button-accent" disabled={disabled}>儲存</button>
        <button type="button" className="button-secondary" disabled={disabled} onClick={close}>取消</button>
      </div>
      {error && <p id="display-name-error" role="alert" className="notice-error mt-3">{error}</p>}
    </form>
  );
}
