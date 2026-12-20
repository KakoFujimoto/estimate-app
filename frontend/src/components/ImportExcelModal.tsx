import { useEffect, useRef, useState } from "react";
import { estimateApi } from "../api/endpoints";
import type { ImportExcelResultDto } from "../types";
import { Alert, Button, errMsg } from "./ui";

export function ImportExcelModal({
  open,
  mode,
  onClose,
  onConfirmed,
}: {
  open: boolean;
  /** "new": ホーム画面から新規見積作成 / "append": 編集中見積の明細末尾へ追記 */
  mode: "new" | "append";
  onClose: () => void;
  onConfirmed: (result: ImportExcelResultDto) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [result, setResult] = useState<ImportExcelResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDragging(false);
    setParsing(false);
    setFileName(null);
    setResult(null);
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !parsing) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, parsing, onClose]);

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    setFileName(file.name);
    setParsing(true);
    try {
      const parsed = await estimateApi.importExcel(file);
      setResult(parsed);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setParsing(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={() => {
        if (!parsing) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-excel-title"
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 id="import-excel-title" className="text-base font-semibold text-text">
              {mode === "new" ? "Excel から新規見積を作成" : "Excel から明細を取り込む"}
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              {mode === "new"
                ? ".xlsx ファイルの明細を読み込み、新規見積の作成画面を開きます"
                : ".xlsx ファイルの明細を現在の見積の末尾に追加します"}
            </p>
          </div>
          <button
            type="button"
            disabled={parsing}
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary hover:bg-bg hover:text-text disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {/* テンプレートダウンロード案内 */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-bg px-4 py-3 text-xs">
            <div className="text-text-secondary">
              専用の入力フォーマット（サンプルデータ・入力ルール付き）を利用できます
            </div>
            <button
              type="button"
              disabled={downloadingTpl}
              onClick={async () => {
                setError(null);
                setDownloadingTpl(true);
                try {
                  await estimateApi.downloadImportTemplate();
                } catch (e) {
                  setError(errMsg(e));
                } finally {
                  setDownloadingTpl(false);
                }
              }}
              className="rounded-md border border-primary bg-surface px-3 py-1.5 font-medium text-primary hover:bg-accent-light disabled:opacity-50"
            >
              {downloadingTpl ? "ダウンロード中..." : "テンプレート (.xlsx) をダウンロード"}
            </button>
          </div>

          {/* ドロップゾーン */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => inputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              dragging
                ? "border-primary bg-accent-light"
                : "border-border bg-bg/50 hover:border-primary/60 hover:bg-bg"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="text-sm font-medium text-text">
              {parsing
                ? "Excel ファイルを解析中..."
                : fileName
                  ? `選択中: ${fileName}（クリックまたはドロップで変更）`
                  : "ここに .xlsx ファイルをドラッグ＆ドロップ、またはクリックして選択"}
            </div>
            <div className="mt-1 text-xs text-muted">対応形式: Excel (.xlsx) / 最大 10MB</div>
          </div>

          {error && <Alert>{error}</Alert>}

          {/* 解析結果プレビュー */}
          {result && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-text">
                  読み込みプレビュー（全 {result.items.length} 行
                  {result.items.length > 10 ? "・先頭10行を表示" : ""}）
                </span>
                {mode === "new" && result.suggestedTitle && (
                  <span className="text-text-secondary">
                    見積タイトル候補: <strong className="text-text">{result.suggestedTitle}</strong>
                  </span>
                )}
              </div>

              {result.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <div className="font-semibold">確認事項（{result.warnings.length} 件）</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {result.warnings.slice(0, 5).map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                    {result.warnings.length > 5 && <li>ほか {result.warnings.length - 5} 件</li>}
                  </ul>
                </div>
              )}

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-bg">
                    <tr>
                      <th className="border-b border-border px-3 py-2 text-left font-medium text-text-secondary">項目名</th>
                      <th className="border-b border-border px-3 py-2 text-right font-medium text-text-secondary">数量</th>
                      <th className="border-b border-border px-3 py-2 text-center font-medium text-text-secondary">単位</th>
                      <th className="border-b border-border px-3 py-2 text-right font-medium text-text-secondary">原単価</th>
                      <th className="border-b border-border px-3 py-2 text-right font-medium text-text-secondary">見積単価</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.slice(0, 10).map((it, idx) => (
                      <tr key={idx} className="odd:bg-surface even:bg-bg">
                        <td className="max-w-xs truncate px-3 py-2 font-medium text-text">
                          {it.parentClientKey !== null ? "└ " : ""}
                          {it.name || "(未入力)"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-text-secondary">
                          {it.amount}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-center text-text-secondary">
                          {it.unitName || "-"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-text-secondary">
                          {it.basicUnitPrice ? Number(it.basicUnitPrice).toLocaleString("ja-JP") : "-"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-text">
                          {it.estimatedUnitPrice ? Number(it.estimatedUnitPrice).toLocaleString("ja-JP") : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-border bg-bg px-6 py-3.5">
          <Button type="button" variant="outline" small disabled={parsing} onClick={onClose}>
            キャンセル
          </Button>
          <Button
            type="button"
            small
            disabled={!result || parsing}
            onClick={() => {
              if (!result) return;
              onConfirmed(result);
              onClose();
            }}
          >
            {mode === "new" ? "この内容で見積を作成" : `${result?.items.length ?? 0} 行を明細に追加`}
          </Button>
        </div>
      </div>
    </div>
  );
}
