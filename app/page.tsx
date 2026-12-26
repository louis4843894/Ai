"use client";

import { userMessage } from "@/lib/user-message";
import { FormEvent, useEffect, useState } from "react";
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
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import { createDraftGroup, listOwnedGroups } from "@/lib/group-buy-data";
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
  const [groups, setGroups] = useState<Group[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionUid, setSessionUid] = useState(user?.uid);

  // Firebase can switch accounts in another tab. Reset before rendering the
  // new session so even a slow or failed list request cannot reveal old data.
  if (sessionUid !== user?.uid) {
    setSessionUid(user?.uid);
    setEmail("");
    setPassword("");
    setDisplayName(null);
    setGroups([]);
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
      router.push(`/groups/${groupId}`);
    } catch (error) {
      setMessage(userMessage(error, "建立草稿失敗。"));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <main className="grid min-h-screen place-items-center text-emerald-950">載入登入狀態中…</main>;
  }

  if (!isFirebaseConfigured) {
    return (
      <main className="mx-auto grid min-h-screen max-w-2xl place-items-center px-6">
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
    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        <header className="mb-9 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="eyebrow">團購好朋友</p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">早安，{display}</h1>
            <p className="mt-2 text-sm text-slate-600">{user.email ?? "Google 帳號"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="button-secondary" disabled={busy} onClick={saveProfile}>
              儲存顯示名稱
            </button>
            <button type="button" className="button-secondary" disabled={busy} onClick={() => auth && signOut(auth).catch(() => setMessage("登出失敗，請再試一次。"))}>
              登出
            </button>
          </div>
        </header>

        <section className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">我的團購</h2>
            <p className="mt-1 text-sm text-slate-600">建立草稿、發布分享，並掌握訂單與採購數量。</p>
          </div>
          <button type="button" className="button-primary" disabled={busy} onClick={createGroup}>
            ＋ 建立團購
          </button>
        </section>

        {message && <p role="status" className="notice mb-5">{message}</p>}
        {groups.length === 0 ? (
          <section className="panel py-14 text-center">
            <p className="text-4xl" aria-hidden="true">🧺</p>
            <h2 className="mt-4 text-xl font-bold">還沒有團購</h2>
            <p className="mt-2 text-slate-600">建立第一個草稿，準備好商品後就能分享給團員。</p>
            <button type="button" className="button-primary mt-6" disabled={busy} onClick={createGroup}>
              建立第一個團購
            </button>
          </section>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((group) => {
              const status = getEffectiveGroupStatus(group);
              return (
                <article key={group.id} className="panel flex min-h-52 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-lg font-bold">{group.name || "未命名團購草稿"}</h3>
                    <span className={`status status-${status}`}>{statusNames[status]}</span>
                  </div>
                  <p className="mt-4 text-sm text-slate-600">
                    截止：{formatTaiwanDate(group.deadline)}
                  </p>
                  <Link className="button-secondary mt-auto self-start" href={`/groups/${group.id}`}>
                    管理團購
                  </Link>
                </article>
              );
            })}
          </div>
        )}
        <p className="mt-8 text-xs text-slate-500">顯示名稱</p>
        <input
          aria-label="顯示名稱"
          className="mt-2 w-full max-w-sm"
          maxLength={50}
          value={displayName ?? user.displayName ?? ""}
          onChange={(event) => setDisplayName(event.target.value)}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-5xl items-center gap-8 px-4 py-10 md:grid-cols-2 sm:px-8">
      <section className="hidden md:block">
        <p className="eyebrow">一起買，剛剛好</p>
        <h1 className="mt-4 max-w-lg text-5xl font-bold leading-tight">
          團購大小事，<br />一頁就搞定。
        </h1>
        <p className="mt-5 max-w-md text-lg leading-8 text-slate-600">
          開團、收單、結單、整理採購清單，讓每一筆登記都清楚好管理。
        </p>
      </section>
      <form className="panel w-full" onSubmit={register}>
        <p className="eyebrow">團長登入</p>
        <h2 className="mt-2 text-3xl font-bold">登入團購好朋友</h2>
        <div className="mt-7 space-y-4">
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
        <div className="mt-5 grid gap-3">
          <button type="button" className="button-primary w-full" disabled={busy} onClick={login}>
            Email／密碼登入
          </button>
          <button type="submit" className="button-secondary w-full" disabled={busy}>
            註冊新帳號
          </button>
          <button type="button" className="button-secondary w-full" disabled={busy} onClick={loginWithGoogle}>
            使用 Google 登入
          </button>
        </div>
        {message && <p role="alert" className="notice-error mt-4">{message}</p>}
        <p className="mt-5 text-xs leading-5 text-slate-500">
          登入代表你是團長；團員透過分享連結即可選購，不需註冊。
        </p>
      </form>
    </main>
  );
}
