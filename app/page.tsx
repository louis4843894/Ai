"use client";

import { userMessage } from "@/lib/user-message";
import { FormEvent, useEffect, useState, useTransition } from "react";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { MarketBasket } from "@/components/market-basket";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import { createDraftGroup, listOwnedGroups, removeDraftGroup, setGroupHidden } from "@/lib/group-buy-data";
import {
  formatTaiwanDate,
  getEffectiveGroupStatus,
  type Group,
} from "@/lib/group-buy-domain";
import {
  getRegistrationDisplayName,
  normalizeDisplayName,
  normalizeEmail,
} from "@/lib/profile-values";

const statusNames = {
  draft: "草稿",
  open: "開放登記",
  closed: "已截止",
  ordered: "已向店家下單",
} as const;

export default function Home() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setBusy] = useState(false);
  const [navigating, startNavigation] = useTransition();
  const busy = saving || navigating;
  const [sessionUid, setSessionUid] = useState(user?.uid);

  // Firebase can switch accounts in another tab. Reset before rendering the
  // new session so even a slow or failed list request cannot reveal old data.
  if (sessionUid !== user?.uid) {
    setSessionUid(user?.uid);
    setEmail("");
    setPassword("");
    setDisplayName(null);
    setGroups(null);
    setShowHidden(false);
    setMessage("");
  }

  useEffect(() => {
    if (!user || !db) return;
    let active = true;
    listOwnedGroups(user.uid)
      .then((ownedGroups) => {
        if (active) setGroups(ownedGroups);
      })
      .catch((error: unknown) => {
        if (active) setMessage(userMessage(error, "讀取團購失敗。"));
      });
    return () => {
      active = false;
    };
  }, [user]);

  async function saveProfile() {
    if (!user || !db) return;
    setBusy(true);
    setMessage("");
    try {
      const name = normalizeDisplayName(displayName ?? user.displayName ?? "");
      if (!name) throw new Error("顯示名稱不可空白。");
      const profileRef = doc(db, "users", user.uid);
      const snapshot = await getDoc(profileRef);
      await updateProfile(user, { displayName: name });
      await setDoc(profileRef, {
        uid: user.uid,
        displayName: name,
        email: user.email ?? "",
        ...(snapshot.exists() ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setMessage("個人資料已儲存。");
    } catch (error) {
      setMessage(userMessage(error, "個人資料儲存失敗。"));
    } finally {
      setBusy(false);
    }
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || !db) return;
    setBusy(true);
    setMessage("");
    try {
      const normalizedEmail = normalizeEmail(email);
      const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      const name = getRegistrationDisplayName(displayName ?? "");
      await updateProfile(credential.user, { displayName: name });
      await setDoc(doc(db, "users", credential.user.uid), {
        uid: credential.user.uid,
        displayName: name,
        email: normalizedEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      setMessage(userMessage(error, "註冊失敗。"));
    } finally {
      setBusy(false);
    }
  }

  async function login() {
    if (!auth) return;
    setBusy(true);
    setMessage("");
    try {
      await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
    } catch (error) {
      setMessage(userMessage(error, "登入失敗。"));
    } finally {
      setBusy(false);
    }
  }

  async function loginWithGoogle() {
    if (!auth) return;
    setBusy(true);
    setMessage("");
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) {
      setMessage(userMessage(error, "Google 登入失敗。"));
    } finally {
      setBusy(false);
    }
  }

  async function createGroup() {
    if (!user) return;
    setBusy(true);
    setMessage("");
    try {
      const groupId = await createDraftGroup(user.uid);
      // Stay disabled until the new page opens, or another click adds a second draft.
      startNavigation(() => router.push(`/groups/${groupId}`));
    } catch (error) {
      setMessage(userMessage(error, "建立草稿失敗。"));
    } finally {
      setBusy(false);
    }
  }

  async function removeDraft(group: Group) {
    if (!user) return;
    if (!window.confirm(`確定刪除「${group.name || "未命名團購草稿"}」嗎？草稿與裡面的商品會永久刪除，無法復原。`)) return;
    setBusy(true);
    setMessage("");
    try {
      await removeDraftGroup(group.id, user.uid);
      setGroups((current) => current?.filter((item) => item.id !== group.id) ?? null);
      setMessage("草稿已刪除。");
    } catch (error) {
      setMessage(userMessage(error, "刪除草稿失敗。"));
    } finally {
      setBusy(false);
    }
  }

  async function changeHidden(group: Group, hidden: boolean) {
    if (!user) return;
    const stillOpen = getEffectiveGroupStatus(group) === "open";
    if (hidden && !window.confirm(`確定隱藏「${group.name}」嗎？只會從你的列表收起來，團員的連結仍然有效${stillOpen ? "，而且會繼續收單" : ""}。`)) return;
    setBusy(true);
    setMessage("");
    try {
      await setGroupHidden(group.id, user.uid, hidden);
      setGroups((current) => current?.map((item) => item.id === group.id ? { ...item, hidden } : item) ?? null);
      setMessage(hidden ? "團購已隱藏。" : "團購已恢復顯示。");
    } catch (error) {
      setMessage(userMessage(error, hidden ? "隱藏團購失敗。" : "恢復團購失敗。"));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <main className="grid min-h-[70vh] place-items-center">載入登入狀態中…</main>;
  }

  if (!isFirebaseConfigured) {
    return (
      <main className="mx-auto grid min-h-[70vh] max-w-2xl place-items-center px-6">
        <section className="panel w-full">
          <p className="eyebrow">Firebase 尚未完成設定</p>
          <h1 className="mt-3 text-2xl font-bold">請設定 Firebase Web App</h1>
          <p className="mt-3 leading-7 text-slate-600">
            複製 <code>docs/firebase-web.example</code> 為 <code>.env.local</code>，並填入 Firebase Web SDK 設定。
          </p>
        </section>
      </main>
    );
  }

  if (user) {
    const display = user.displayName ?? "團長";
    const visibleGroups = groups?.filter((group) => !group.hidden) ?? [];
    const hiddenGroups = groups?.filter((group) => group.hidden) ?? [];
    const viewingHidden = showHidden && hiddenGroups.length > 0;
    const listed = viewingHidden ? hiddenGroups : visibleGroups;
    const countOf = (...statuses: Array<Group["status"]>) =>
      visibleGroups.filter((group) => statuses.includes(getEffectiveGroupStatus(group))).length;
    return (
      <main className="pb-24">
        <header className="band band-lift overflow-hidden">
          <div className="page-width grid items-end gap-6 pt-8 md:grid-cols-[minmax(0,1fr)_19rem]">
            <div className="min-w-0 md:pb-6">
              <h1 className="text-3xl font-bold sm:text-4xl">早安，{display}</h1>
              <p className="mt-2 break-all text-emerald-50/80">{user.email ?? "Google 帳號"}</p>
              <dl className="mt-6 flex gap-8">
                {([["收單中", countOf("open")], ["準備中", countOf("draft")], ["已收單", countOf("closed", "ordered")]] as const).map(([label, count]) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="text-sm text-emerald-50/80">{label}</dt>
                    <dd className="text-3xl font-bold tabular-nums">{groups ? count : "–"}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-6 flex flex-wrap gap-3">
                <button type="button" className="button-accent" disabled={busy} onClick={createGroup}>＋ 建立團購</button>
                <button type="button" className="button-secondary" disabled={busy} onClick={() => auth && signOut(auth).catch(() => setMessage("登出失敗，請再試一次。"))}>
                  登出
                </button>
              </div>
            </div>
            <MarketBasket className="hidden w-full md:block" />
          </div>
        </header>

        <div className="page-width lift">
          <section className="panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold">{viewingHidden ? "已隱藏的團購" : "我的團購"}</h2>
              {hiddenGroups.length > 0 && (
                <button type="button" className="button-quiet" onClick={() => setShowHidden(!viewingHidden)}>
                  {viewingHidden ? "回到我的團購" : `查看已隱藏（${hiddenGroups.length}）`}
                </button>
              )}
            </div>
            {message && <p role="status" className="notice mt-4">{message}</p>}
            {!groups ? (
              !message && <p className="empty mt-5">載入團購中…</p>
            ) : listed.length === 0 ? (
              <div className="grid place-items-center py-8 text-center">
                <MarketBasket className="w-52" />
                <h3 className="mt-5 text-xl font-bold">{hiddenGroups.length > 0 ? "目前沒有顯示中的團購" : "還沒有團購"}</h3>
                <p className="mt-2 text-slate-600">建立草稿，準備好商品後就能分享給團員。</p>
                <button type="button" className="button-primary mt-5" disabled={busy} onClick={createGroup}>建立新草稿</button>
              </div>
            ) : (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {listed.map((group) => {
                  const status = getEffectiveGroupStatus(group);
                  return (
                    <article key={group.id} className={`group-card group-card-${status}`}>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="min-w-0 text-lg font-bold">{group.name || "未命名團購草稿"}</h3>
                        <span className={`status status-${status}`}>{statusNames[status]}</span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-sm text-slate-700">{group.description || "還沒有填寫說明"}</p>
                      <p className="mt-3 text-sm font-semibold">截止：{formatTaiwanDate(group.deadline)}</p>
                      <div className="mt-auto flex items-center justify-between gap-2 pt-5">
                        <Link className="button-primary" href={`/groups/${group.id}`}>管理團購</Link>
                        {group.status === "draft" ? (
                          <button type="button" className="button-quiet danger" disabled={busy} onClick={() => void removeDraft(group)}>刪除草稿</button>
                        ) : (
                          <button type="button" className="button-quiet" disabled={busy} onClick={() => void changeHidden(group, !group.hidden)}>
                            {group.hidden ? "恢復顯示" : "隱藏"}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel mt-6 flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-64">
              <label htmlFor="display-name">顯示名稱</label>
              {/* Locked while registration still saves the name, which would otherwise merge with typed text. */}
              <input id="display-name" maxLength={50} disabled={busy} value={displayName ?? user.displayName ?? ""} onChange={(event) => setDisplayName(event.target.value)} />
            </div>
            <button type="button" className="button-secondary" disabled={busy} onClick={saveProfile}>儲存顯示名稱</button>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="login-page">
      <section className="band">
        <div className="mx-auto flex h-full max-w-xl flex-col justify-center px-6 py-8 sm:px-10">
          <h1 className="text-3xl font-bold sm:text-5xl sm:leading-tight">
            團購大小事，<br />一頁就搞定。
          </h1>
          <p className="mt-4 max-w-md text-emerald-50/85 sm:text-lg">
            開團、收單、結單、整理採購清單，讓每一筆登記都清楚好管理。
          </p>
          <MarketBasket className="mt-6 hidden w-full max-w-md sm:block" />
        </div>
      </section>
      <form className="mx-auto w-full max-w-md self-center px-4 py-8 sm:px-6" onSubmit={register}>
        <h2 className="text-2xl font-bold sm:text-3xl">登入團購好朋友</h2>
        <p className="mt-2 text-slate-600">給團長使用。團員透過分享連結就能選購，不需註冊。</p>
        <button type="button" className="button-secondary mt-6 w-full" disabled={busy} onClick={loginWithGoogle}>
          <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true" focusable="false">
            <path fill="#4285f4" d="M45 24.5c0-1.6-.1-2.7-.4-4H24v7.5h12c-.2 2-1.6 4.9-4.5 6.9l6.9 5.4c4.2-3.9 6.6-9.5 6.6-15.8z" />
            <path fill="#34a853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-6.9-5.4c-1.9 1.3-4.3 2.2-7.6 2.2-5.8 0-10.7-3.8-12.5-9.2l-7.1 5.5C8 41 15.4 46 24 46z" />
            <path fill="#fbbc05" d="M11.5 28.3a13.7 13.7 0 0 1 0-8.6l-7.1-5.5a22 22 0 0 0 0 19.6z" />
            <path fill="#ea4335" d="M24 10.5c4.1 0 6.9 1.8 8.5 3.3l6.2-6C34.9 4.2 29.9 2 24 2 15.4 2 8 7 4.4 14.2l7.1 5.5c1.8-5.4 6.7-9.2 12.5-9.2z" />
          </svg>
          使用 Google 登入
        </button>
        <p className="my-5 text-center text-sm text-slate-600">或使用電子郵件</p>
        <div className="space-y-4">
          <div>
            <label htmlFor="email">電子郵件</label>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div>
            <label htmlFor="password">密碼</label>
            <input id="password" type="password" required minLength={6} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          <div>
            <label htmlFor="name">顯示名稱（註冊時使用）</label>
            <input id="name" autoComplete="name" value={displayName ?? ""} onChange={(event) => setDisplayName(event.target.value)} />
          </div>
        </div>
        {message && <p role="alert" className="notice-error mt-4">{message}</p>}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button type="button" className="button-primary" disabled={busy} onClick={login}>Email／密碼登入</button>
          <button type="submit" className="button-secondary" disabled={busy}>註冊新帳號</button>
        </div>
      </form>
    </main>
  );
}
