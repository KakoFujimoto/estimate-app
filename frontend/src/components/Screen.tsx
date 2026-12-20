import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BackButton } from "./ui";

/** 全画面ヘッダ右端の共通ユーザーメニュー (ドロップダウンからログアウト) */
export function UserMenu({ beforeLogout }: { beforeLogout?: () => boolean }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text transition-colors hover:bg-bg"
      >
        <span
          className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-white"
          aria-hidden="true"
        >
          {(user.name || "?").slice(0, 1)}
        </span>
        <span className="max-w-[8rem] truncate">{user.name}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`text-text-secondary transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-1.5 w-44 overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg"
        >
          <div className="border-b border-border px-3 py-2">
            <div className="truncate text-xs font-semibold text-text">{user.name}</div>
            <div className="truncate text-[11px] text-muted">{user.loginId}</div>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              if (beforeLogout && !beforeLogout()) return;
              logout();
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-danger transition-colors hover:bg-bg"
          >
            ログアウト
          </button>
        </div>
      )}
    </div>
  );
}

/** Figma のロゴ (緑の角丸四角 + EstiPro) */
export function Logo({ size = "md", onDark }: { size?: "md" | "lg"; onDark?: boolean }) {
  const box = size === "lg" ? "h-8 w-8" : "h-6 w-6";
  return (
    <div className="flex items-center gap-3">
      <div className={`${box} rounded bg-accent`} />
      <span
        className={`font-sans font-bold tracking-wide ${size === "lg" ? "text-lg font-semibold" : "text-base"} ${
          onDark ? "text-white" : "text-primary"
        }`}
      >
        EstiPro
      </span>
    </div>
  );
}

/**
 * Figma のサブ画面: 白ヘッダ (← ホーム | タイトル) + 背景 bg の本文。
 * ホームだけは独自ヘッダなので使わない。
 */
export function Screen({
  title,
  backTo = "/",
  backLabel = "ホーム",
  right,
  tabs,
  maxWidth = "max-w-7xl",
  children,
}: {
  title: string;
  backTo?: string;
  backLabel?: string;
  right?: ReactNode;
  /** ヘッダ直下に置く白帯 (タブ) */
  tabs?: ReactNode;
  maxWidth?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="border-b border-border bg-surface">
        <div className="flex h-14 w-full items-center gap-4 px-6">
          <BackButton label={backLabel} onClick={() => navigate(backTo)} />
          <div className="h-[18px] w-px bg-border" />
          <h1 className="text-sm font-semibold text-text">{title}</h1>
          <div className="ml-auto flex items-center gap-3">
            {right}
            {right && <div className="h-[18px] w-px bg-border" />}
            <UserMenu />
          </div>
        </div>
      </header>
      {tabs}
      <main className={`mx-auto w-full flex-1 px-6 py-8 ${maxWidth}`}>{children}</main>
    </div>
  );
}
