import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";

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
  backLabel = "← ホーム",
  right,
  tabs,
  maxWidth = "max-w-5xl",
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
        <div className={`mx-auto flex h-14 items-center gap-4 px-6 ${maxWidth}`}>
          <button type="button" onClick={() => navigate(backTo)} className="text-sm text-text-secondary">
            {backLabel}
          </button>
          <div className="h-[18px] w-px bg-border" />
          <h1 className="text-sm font-semibold text-text">{title}</h1>
          {right && <div className="ml-auto flex items-center gap-3">{right}</div>}
        </div>
      </header>
      {tabs}
      <main className={`mx-auto w-full flex-1 px-6 py-8 ${maxWidth}`}>{children}</main>
    </div>
  );
}
