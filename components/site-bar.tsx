import Link from "next/link";

export function SiteBar() {
  return (
    <div className="site-bar">
      <Link href="/" className="page-width flex min-h-14 items-center gap-2.5 font-extrabold tracking-wide text-white">
        <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true" focusable="false">
          <circle cx="12" cy="11" r="6" fill="#ff9d2e" /><circle cx="21" cy="11" r="6" fill="#e9502e" />
          <path d="M3 14h26l-3 13q-.5 2-3 2H9q-2.5 0-3-2z" fill="#f3c988" /><path d="M3 14h26l-.8 4H3.8z" fill="#d79d54" />
        </svg>
        團購好朋友
      </Link>
    </div>
  );
}
