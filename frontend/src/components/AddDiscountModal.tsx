import { useEffect, useMemo, useState } from "react";
import { formatYen } from "../lib/format";
import { Button } from "./ui";

export interface DiscountResult {
  name: string;
  /** 正の値引額 (登録時はマイナス単価になる) */
  amount: number;
}

export function AddDiscountModal({
  open,
  baseSubtotal,
  onClose,
  onAdd,
}: {
  open: boolean;
  /** 現在の見積小計 (税抜) */
  baseSubtotal: number;
  onClose: () => void;
  onAdd: (result: DiscountResult) => void;
}) {
  const [mode, setMode] = useState<"amount" | "percent">("amount");
  const [name, setName] = useState("出精値引き");
  const [amountInput, setAmountInput] = useState("");
  const [percentInput, setPercentInput] = useState("5");

  useEffect(() => {
    if (!open) return;
    setMode("amount");
    setName("出精値引き");
    setAmountInput("");
    setPercentInput("5");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const discountAmount = useMemo(() => {
    if (mode === "amount") {
      const n = Math.abs(Math.round(Number(amountInput)));
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
    const p = Number(percentInput);
    if (!Number.isFinite(p) || p <= 0 || baseSubtotal <= 0) return 0;
    return Math.round((baseSubtotal * p) / 100);
  }, [mode, amountInput, percentInput, baseSubtotal]);

  const effectiveName = useMemo(() => {
    const trimmed = name.trim() || "出精値引き";
    if (mode === "percent" && trimmed === "出精値引き" && percentInput.trim()) {
      return `出精値引き (${percentInput.trim()}%)`;
    }
    return trimmed;
  }, [name, mode, percentInput]);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (discountAmount <= 0) return;
    onAdd({
      name: effectiveName,
      amount: discountAmount,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-discount-title"
        className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 id="add-discount-title" className="text-base font-semibold text-text">
              値引を追加
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              金額指定または全体小計からの％計算で値引行を明細末尾に追加します
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary hover:bg-bg hover:text-text"
          >
            ✕
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 px-6 py-5">
          {/* モード切替 */}
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-bg p-1">
            <button
              type="button"
              onClick={() => setMode("amount")}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                mode === "amount"
                  ? "bg-primary text-white shadow-sm"
                  : "text-text-secondary hover:text-text"
              }`}
            >
              金額で値引
            </button>
            <button
              type="button"
              onClick={() => setMode("percent")}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                mode === "percent"
                  ? "bg-primary text-white shadow-sm"
                  : "text-text-secondary hover:text-text"
              }`}
            >
              全体から％値引
            </button>
          </div>

          {/* 項目名 */}
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">項目名</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="出精値引き"
              maxLength={100}
              className="ui-input py-2 text-sm"
            />
          </div>

          {/* 金額 or ％ */}
          {mode === "amount" ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                値引額（税抜・円）
              </label>
              <input
                autoFocus
                type="number"
                min={1}
                step={1}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="例: 50000"
                className="ui-input py-2 text-right font-mono text-sm"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                値引率（%）※現在の小計 {formatYen(baseSubtotal)} に対して計算
              </label>
              <div className="flex items-center gap-2">
                <input
                  autoFocus
                  type="number"
                  min={0.1}
                  max={100}
                  step={0.1}
                  value={percentInput}
                  onChange={(e) => setPercentInput(e.target.value)}
                  placeholder="例: 5"
                  className="ui-input py-2 text-right font-mono text-sm"
                />
                <span className="text-sm font-medium text-text-secondary">%</span>
              </div>
            </div>
          )}

          {/* プレビュー */}
          <div className="rounded-lg border border-border bg-bg px-4 py-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">追加される値引額</span>
              <span className="font-mono text-sm font-bold text-[#c0392b]">
                {discountAmount > 0 ? formatYen(-discountAmount) : "-"}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between border-t border-border pt-1.5">
              <span className="text-text-secondary">値引後の小計（税抜）</span>
              <span className="font-mono text-sm font-semibold text-text">
                {formatYen(baseSubtotal - discountAmount)}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-muted">
              ※消費税は見積内の税率構成に応じて自動按分されます
            </p>
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <Button type="button" variant="outline" small onClick={onClose}>
              キャンセル
            </Button>
            <Button type="submit" small disabled={discountAmount <= 0}>
              + 値引を追加
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
