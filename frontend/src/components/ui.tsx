import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "accent" | "outline" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-primary font-semibold text-white hover:bg-primary-dark",
  accent: "bg-accent font-semibold text-white hover:bg-accent-dark",
  outline: "border border-border bg-surface font-medium text-text-secondary hover:bg-bg",
  ghost: "font-medium text-text-secondary hover:bg-bg",
  danger: "border border-danger bg-surface font-medium text-danger hover:bg-danger/5",
};

/** Figma のボタン: 角丸 lg、primary は濃紺ベタ、outline は細罫線 */
export function Button({
  variant = "primary",
  small,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean }) {
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        small ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm"
      } ${variants[variant]} ${className}`}
    />
  );
}

/** Figma のカード: 角丸 xl + 細罫線。flush = 本文の余白なし (テーブル用) */
export function Card({
  title,
  description,
  actions,
  children,
  className = "",
  flush,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={`overflow-hidden rounded-xl border border-border bg-surface ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
          <div className="min-w-0">
            <span className="text-sm font-semibold text-text">{title}</span>
            {description && <span className="ml-3 text-xs text-muted">{description}</span>}
          </div>
          {actions}
        </header>
      )}
      <div className={flush ? "" : "p-6"}>{children}</div>
    </section>
  );
}

export function Field({
  label,
  required,
  children,
  className = "",
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-medium text-text-secondary">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </span>
      {children}
    </label>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "success"; children: ReactNode }) {
  const cls =
    kind === "error"
      ? "border-danger/30 bg-danger/5 text-danger"
      : "border-accent/30 bg-accent-light text-accent-dark";
  return <div className={`mb-4 rounded-lg border px-4 py-2.5 text-sm ${cls}`}>{children}</div>;
}

export function Spinner({ label = "読み込み中..." }: { label?: string }) {
  return <div className="py-10 text-center text-sm text-muted">{label}</div>;
}

export function Badge({ children, tone = "primary" }: { children: ReactNode; tone?: "primary" | "accent" | "muted" }) {
  const cls = {
    primary: "bg-[#ede9fe] text-[#5b21b6]",
    accent: "bg-accent-light text-accent",
    muted: "bg-bg text-muted",
  }[tone];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

/** Figma のタブ: 白帯 + 下線 (primary) */
export function TabBar<T extends string>({
  tabs,
  value,
  onChange,
  maxWidth = "max-w-5xl",
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (k: T) => void;
  maxWidth?: string;
}) {
  return (
    <div className="border-b border-border bg-surface">
      <div className={`mx-auto flex overflow-x-auto px-6 ${maxWidth}`}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            className={`whitespace-nowrap border-b-2 px-5 py-3.5 text-sm font-medium ${
              value === t.key ? "border-primary text-primary" : "border-transparent text-muted"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Th({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <th className={`whitespace-nowrap bg-bg px-4 py-3 text-left text-xs font-medium text-muted ${className}`}>
      {children}
    </th>
  );
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`border-t border-border px-4 py-3 text-sm ${className}`}>{children}</td>;
}

export function EmptyRow({ colSpan, title, hint }: { colSpan: number; title: string; hint?: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-6 py-14 text-center">
        <div className="text-sm font-medium text-text-secondary">{title}</div>
        {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
      </td>
    </tr>
  );
}

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : "エラーが発生しました";
}
