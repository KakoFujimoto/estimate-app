import { useEffect, useMemo, useState } from "react";
import { estimateApi } from "../api/endpoints";
import { formatLocalDate, formatYen } from "../lib/format";
import type { EstimateDetailDto, EstimateListItemDto } from "../types";
import { Alert, Button, EmptyRow, Spinner, errMsg } from "./ui";

const nameOf = (e: EstimateListItemDto) => e.title || e.estimateName || "(無題)";

export function ImportEstimateModal({
  open,
  excludeId,
  onClose,
  onImported,
}: {
  open: boolean;
  excludeId?: number | null;
  onClose: () => void;
  onImported: (detail: EstimateDetailDto) => void;
}) {
  const [estimates, setEstimates] = useState<EstimateListItemDto[] | null>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setError(null);
    setQuery("");
    setSelectedId(null);
    setEstimates(null);
    estimateApi
      .list()
      .then((list) => {
        if (!alive) return;
        setEstimates(list.filter((e) => e.id !== excludeId));
      })
      .catch((e) => {
        if (!alive) return;
        setError(errMsg(e));
        setEstimates([]);
      });
    return () => {
      alive = false;
    };
  }, [open, excludeId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loadingDetail) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loadingDetail, onClose]);

  const filtered = useMemo(() => {
    if (!estimates) return [];
    const q = query.trim();
    if (!q) return estimates;
    return estimates.filter((e) =>
      [nameOf(e), e.estimateNumber, e.addressName, e.personInChargeName].some((v) =>
        (v ?? "").includes(q),
      ),
    );
  }, [estimates, query]);

  const selected = useMemo(
    () => (selectedId === null ? null : filtered.find((e) => e.id === selectedId) ?? null),
    [filtered, selectedId],
  );

  const handleImport = async (id: number) => {
    setError(null);
    setLoadingDetail(true);
    try {
      const detail = await estimateApi.get(id);
      onImported(detail);
      onClose();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoadingDetail(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={() => {
        if (!loadingDetail) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-estimate-title"
        className="flex max-h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 id="import-estimate-title" className="text-base font-semibold text-text">
              見積を追加（明細を取り込む）
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              選択した見積を見出し行＋配下明細として末尾に複製します（追加後は Alt+→ やドラッグで階層移動できます）
            </p>
          </div>
          <button
            type="button"
            disabled={loadingDetail}
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary hover:bg-bg hover:text-text disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-border bg-bg px-6 py-3">
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="見積番号・見積名称・宛先・担当者で検索"
            className="ui-input bg-surface py-2 text-xs"
          />
          {error && <div className="mt-3"><Alert>{error}</Alert></div>}
        </div>

        {/* Table */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {estimates === null ? (
            <Spinner />
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-bg">
                <tr>
                  <th className="whitespace-nowrap border-b border-border px-4 py-2.5 text-left text-xs font-medium text-text-secondary">
                    見積番号
                  </th>
                  <th className="whitespace-nowrap border-b border-border px-4 py-2.5 text-left text-xs font-medium text-text-secondary">
                    見積名称
                  </th>
                  <th className="whitespace-nowrap border-b border-border px-4 py-2.5 text-left text-xs font-medium text-text-secondary">
                    宛先
                  </th>
                  <th className="whitespace-nowrap border-b border-border px-4 py-2.5 text-left text-xs font-medium text-text-secondary">
                    担当者
                  </th>
                  <th className="whitespace-nowrap border-b border-border px-4 py-2.5 text-left text-xs font-medium text-text-secondary">
                    更新日
                  </th>
                  <th className="whitespace-nowrap border-b border-border px-4 py-2.5 text-right text-xs font-medium text-text-secondary">
                    見積金額
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <EmptyRow
                    colSpan={6}
                    title={query ? "該当する見積が見つかりません" : "取り込める見積がありません"}
                  />
                ) : (
                  filtered.map((e) => {
                    const isSelected = e.id === selectedId;
                    return (
                      <tr
                        key={e.id}
                        onClick={() => setSelectedId(e.id)}
                        onDoubleClick={() => {
                          if (!loadingDetail) void handleImport(e.id);
                        }}
                        className={`cursor-pointer border-b border-border transition-colors ${
                          isSelected
                            ? "bg-accent-light"
                            : "odd:bg-surface even:bg-bg hover:bg-accent-light/50"
                        }`}
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">
                          {e.estimateNumber ?? "-"}
                        </td>
                        <td className="max-w-xs px-4 py-3">
                          <div className="truncate font-medium text-text">{nameOf(e)}</div>
                        </td>
                        <td className="max-w-[10rem] truncate px-4 py-3 text-xs text-text-secondary">
                          {e.addressName || "-"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-text-secondary">
                          {e.personInChargeName || "-"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">
                          {formatLocalDate(e.updatedAt)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-medium text-text">
                          {formatYen(e.total)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border bg-bg px-6 py-3.5">
          <div className="text-xs text-text-secondary">
            {selected ? (
              <span>
                選択中: <strong className="text-text">{nameOf(selected)}</strong>（{formatYen(selected.total)}）
              </span>
            ) : (
              "取り込む見積を選択してください（ダブルクリックでも追加できます）"
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <Button type="button" variant="outline" small disabled={loadingDetail} onClick={onClose}>
              キャンセル
            </Button>
            <Button
              type="button"
              small
              disabled={!selected || loadingDetail}
              onClick={() => selected && void handleImport(selected.id)}
            >
              {loadingDetail ? "取り込み中..." : "+ この見積を追加"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
