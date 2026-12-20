import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { estimateApi, masterApi } from "../api/endpoints";
import { BackIcon, PencilIcon, TrashIcon } from "../components/icons";
import { ImportExcelModal } from "../components/ImportExcelModal";
import { Logo, UserMenu } from "../components/Screen";
import { Alert, EmptyRow, errMsg } from "../components/ui";
import { formatLocalDate, marginTone } from "../lib/format";
import type { EstimateListItemDto, UserDto } from "../types";

type SortKey = "updatedAt" | "total" | "grossProfitRate" | "estimateNumber";
type SortDir = "asc" | "desc";

const yen = (n: number) => `¥${Math.round(n).toLocaleString("ja-JP")}`;
const nameOf = (e: EstimateListItemDto) => e.title || e.estimateName || "(無題)";
const fmtIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function HomePage() {
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [personId, setPersonId] = useState<string>("");
  const [limit, setLimit] = useState<number>(10); // 0 = 全件
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [updatedFrom, setUpdatedFrom] = useState("");
  const [updatedTo, setUpdatedTo] = useState("");
  const [minTotal, setMinTotal] = useState("");
  const [maxTotal, setMaxTotal] = useState("");
  const [maxMargin, setMaxMargin] = useState(""); // "", "0.2", "0.3"
  const [sortBy, setSortBy] = useState<SortKey>("updatedAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const [users, setUsers] = useState<UserDto[]>([]);
  const [excelImportOpen, setExcelImportOpen] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [estimates, setEstimates] = useState<EstimateListItemDto[] | null>(null);
  const [trashed, setTrashed] = useState<EstimateListItemDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    masterApi
      .users()
      .then(setUsers)
      .catch(() => setUsers([]));
  }, []);

  const hasFilter =
    query.trim() !== "" ||
    personId !== "" ||
    updatedFrom !== "" ||
    updatedTo !== "" ||
    minTotal !== "" ||
    maxTotal !== "" ||
    maxMargin !== "";

  const clearFilters = () => {
    setQuery("");
    setPersonId("");
    setUpdatedFrom("");
    setUpdatedTo("");
    setMinTotal("");
    setMaxTotal("");
    setMaxMargin("");
  };

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  const setPeriodPreset = (months: number) => {
    const now = new Date();
    const from =
      months === 0
        ? new Date(now.getFullYear(), now.getMonth(), 1)
        : new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
    setUpdatedFrom(fmtIso(from));
    setUpdatedTo(fmtIso(now));
  };

  // 通常の見積: 条件付き検索・ソート・件数制限 (API 側)
  useEffect(() => {
    if (showTrash) return;
    const q = query.trim();
    const t = setTimeout(() => {
      estimateApi
        .list({
          recent: hasFilter ? undefined : limit > 0 ? limit : undefined,
          q: q || undefined,
          personInChargeId: personId ? Number(personId) : undefined,
          updatedFrom: updatedFrom || undefined,
          updatedTo: updatedTo || undefined,
          minTotal: minTotal !== "" ? Number(minTotal) : undefined,
          maxTotal: maxTotal !== "" ? Number(maxTotal) : undefined,
          maxGrossProfitRate: maxMargin !== "" ? Number(maxMargin) : undefined,
          sortBy,
          sortDir,
        })
        .then(setEstimates)
        .catch((e) => {
          setError(errMsg(e));
          setEstimates([]);
        });
    }, q || minTotal || maxTotal ? 250 : 0);
    return () => clearTimeout(t);
  }, [
    query,
    personId,
    limit,
    updatedFrom,
    updatedTo,
    minTotal,
    maxTotal,
    maxMargin,
    sortBy,
    sortDir,
    hasFilter,
    showTrash,
    reload,
  ]);

  // ゴミ箱 (件数表示のため常に取得。検索は画面側で絞り込み)
  const loadTrash = useCallback(async () => {
    try {
      setTrashed(await estimateApi.trash());
    } catch (e) {
      setError(errMsg(e));
      setTrashed([]);
    }
  }, []);
  useEffect(() => {
    void loadTrash();
  }, [loadTrash, reload]);

  const matches = (e: EstimateListItemDto) => {
    const q = query.trim();
    return (
      !q ||
      [nameOf(e), e.estimateNumber, e.addressName, e.personInChargeName].some((v) => (v ?? "").includes(q))
    );
  };

  const displayed = showTrash ? (trashed ?? []).filter(matches) : (estimates ?? []);
  const loading = showTrash ? trashed === null : estimates === null;

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      setReload((n) => n + 1);
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const moveToTrash = (e: EstimateListItemDto) => {
    if (window.confirm(`「${nameOf(e)}」をゴミ箱へ移動しますか？`)) {
      void run(() => estimateApi.remove(e.id), "ゴミ箱へ移動しました");
    }
  };
  const restore = (e: EstimateListItemDto) => run(() => estimateApi.restore(e.id), "見積を復元しました");
  const purge = (e: EstimateListItemDto) => {
    if (window.confirm(`「${nameOf(e)}」を完全に削除しますか？\nこの操作は取り消せません。`)) {
      void run(() => estimateApi.purge(e.id), "完全に削除しました");
    }
  };

  const trashCount = trashed?.length ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-border bg-surface">
        <div className="flex h-14 w-full items-center justify-between px-6">
          <Logo />
          <UserMenu />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        {/* Page title + actions */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-text">ホーム</h1>
            <p className="mt-0.5 text-sm text-text-secondary">直近の見積を確認・管理できます</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setExcelImportOpen(true)}
              className="rounded-lg border-[1.5px] border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:bg-bg"
            >
              Excel取込
            </button>
            <button
              type="button"
              onClick={() => navigate("/masters")}
              className="rounded-lg border-[1.5px] border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:bg-bg"
            >
              マスタ管理
            </button>
            <button
              type="button"
              onClick={() => navigate("/estimate-setup")}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white"
            >
              <span className="text-[1.1rem] leading-none">+</span>
              新規見積
            </button>
          </div>
        </div>

        {error && <Alert>{error}</Alert>}
        {notice && <Alert kind="success">{notice}</Alert>}

        {/* Recent estimates */}
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
            <div className="flex items-center gap-3">
              <div>
                <h2 className="text-sm font-semibold text-text">
                  {showTrash ? "ゴミ箱" : hasFilter ? `検索結果（${displayed.length} 件）` : "最近の見積"}
                </h2>
                {showTrash && (
                  <p className="mt-1 text-xs text-muted">削除した見積を復元、または完全に削除できます</p>
                )}
              </div>
              {!showTrash && hasFilter && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-md border border-border bg-bg px-2.5 py-1 text-xs text-text-secondary hover:text-text"
                >
                  条件をクリア
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder={
                  showTrash
                    ? "見積名・取引先・担当者で検索"
                    : "件名・番号・宛先・担当者・場所・明細（スペースでAND）"
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-72 rounded-lg border border-border bg-bg px-3 py-2 text-xs text-text outline-none focus:border-primary"
              />
              {!showTrash && (
                <>
                  <select
                    value={personId}
                    onChange={(e) => setPersonId(e.target.value)}
                    aria-label="担当者で絞り込み"
                    className="rounded-lg border border-border bg-bg px-2.5 py-2 text-xs text-text outline-none focus:border-primary"
                  >
                    <option value="">担当者: 全員</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  {!hasFilter && (
                    <select
                      value={limit}
                      onChange={(e) => setLimit(Number(e.target.value))}
                      aria-label="表示件数"
                      className="rounded-lg border border-border bg-bg px-2.5 py-2 text-xs text-text outline-none focus:border-primary"
                    >
                      <option value={10}>直近 10 件</option>
                      <option value={30}>直近 30 件</option>
                      <option value={0}>全件表示</option>
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className={`whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      showAdvanced || updatedFrom || updatedTo || minTotal || maxTotal || maxMargin
                        ? "border-primary bg-accent-light text-primary"
                        : "border-border bg-surface text-text-secondary hover:bg-bg"
                    }`}
                  >
                    詳細フィルタ {showAdvanced ? "▴" : "▾"}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowTrash((v) => !v);
                  clearFilters();
                  setShowAdvanced(false);
                  setNotice(null);
                  setError(null);
                }}
                className={`flex items-center gap-2 whitespace-nowrap rounded-lg border border-border px-3 py-2 text-xs font-medium ${
                  showTrash ? "bg-accent-light text-primary" : "bg-surface text-text-secondary"
                }`}
              >
                {showTrash ? <BackIcon /> : <TrashIcon />}
                {showTrash ? "見積一覧に戻る" : `ゴミ箱を見る${trashCount ? `（${trashCount}）` : ""}`}
              </button>
            </div>
          </div>

          {/* 詳細フィルタ */}
          {!showTrash && showAdvanced && (
            <div className="flex flex-wrap items-end gap-4 border-b border-border bg-bg/60 px-6 py-3.5 text-xs">
              <div>
                <div className="mb-1 font-medium text-text-secondary">最終更新日</div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={updatedFrom}
                    onChange={(e) => setUpdatedFrom(e.target.value)}
                    className="rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-text"
                  />
                  <span className="text-muted">〜</span>
                  <input
                    type="date"
                    value={updatedTo}
                    onChange={(e) => setUpdatedTo(e.target.value)}
                    className="rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-text"
                  />
                  <button
                    type="button"
                    onClick={() => setPeriodPreset(0)}
                    className="rounded border border-border bg-surface px-2 py-1 text-[11px] text-text-secondary hover:bg-bg"
                  >
                    今月
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeriodPreset(3)}
                    className="rounded border border-border bg-surface px-2 py-1 text-[11px] text-text-secondary hover:bg-bg"
                  >
                    過去3ヶ月
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 font-medium text-text-secondary">見積金額（税込・円）</div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    placeholder="下限"
                    value={minTotal}
                    onChange={(e) => setMinTotal(e.target.value)}
                    className="w-28 rounded-md border border-border bg-surface px-2 py-1.5 text-right font-mono text-xs text-text"
                  />
                  <span className="text-muted">〜</span>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    placeholder="上限"
                    value={maxTotal}
                    onChange={(e) => setMaxTotal(e.target.value)}
                    className="w-28 rounded-md border border-border bg-surface px-2 py-1.5 text-right font-mono text-xs text-text"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 font-medium text-text-secondary">粗利率</div>
                <select
                  value={maxMargin}
                  onChange={(e) => setMaxMargin(e.target.value)}
                  className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-text"
                >
                  <option value="">すべて</option>
                  <option value="0.2">20% 未満（要確認）</option>
                  <option value="0.3">30% 未満</option>
                </select>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-bg">
                  {(
                    [
                      { label: "見積番号", sort: "estimateNumber" as SortKey },
                      { label: "見積名称", sort: null },
                      { label: "宛先", sort: null },
                      { label: "担当者", sort: null },
                      { label: "最終更新日", sort: "updatedAt" as SortKey },
                      { label: "見積金額", sort: "total" as SortKey },
                      { label: "粗利率", sort: "grossProfitRate" as SortKey },
                      { label: "操作", sort: null },
                    ] as const
                  ).map((col) => {
                    const active = !showTrash && col.sort !== null && sortBy === col.sort;
                    return (
                      <th
                        key={col.label}
                        className="whitespace-nowrap border-b border-border px-4 py-3 text-left text-xs font-medium text-muted"
                      >
                        {!showTrash && col.sort ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(col.sort)}
                            className={`inline-flex items-center gap-1 hover:text-text ${
                              active ? "font-semibold text-primary" : ""
                            }`}
                          >
                            {col.label}
                            <span className="text-[10px]" aria-hidden="true">
                              {active ? (sortDir === "desc" ? "▼" : "▲") : "⇅"}
                            </span>
                          </button>
                        ) : (
                          col.label
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <EmptyRow colSpan={8} title="読み込み中..." />
                ) : displayed.length === 0 ? (
                  <EmptyRow
                    colSpan={8}
                    title={showTrash ? "ゴミ箱は空です" : "該当する見積がありません"}
                    hint={showTrash ? "削除した見積はここに表示されます" : undefined}
                  />
                ) : (
                  displayed.map((est, i) => {
                    const gm = est.grossProfitRate * 100;
                    return (
                      <tr
                        key={est.id}
                        className={`transition-colors hover:bg-bg ${showTrash ? "" : "cursor-pointer"} ${
                          i < displayed.length - 1 ? "border-b border-border" : ""
                        }`}
                        onClick={() => {
                          if (!showTrash) navigate(`/estimates/${est.id}`);
                        }}
                      >
                        <td className="whitespace-nowrap px-4 py-4 font-mono text-xs text-muted">
                          {est.estimateNumber ?? "-"}
                        </td>
                        <td className="max-w-xs px-4 py-4">
                          <div className="truncate text-sm font-medium text-text">{nameOf(est)}</div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-sm text-text-secondary">
                          {est.addressName ?? "-"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-sm text-text-secondary">
                          {est.personInChargeName ?? "-"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 font-mono text-xs text-muted">
                          {formatLocalDate(est.updatedAt)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right">
                          <div className="font-mono text-sm font-semibold text-text">{yen(est.subtotal)}</div>
                          <div className="font-mono text-[0.7rem] text-muted">(消費税 {yen(est.taxAmount)})</div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right">
                          <span
                            className="font-mono text-sm font-semibold"
                            style={{ color: marginTone(gm).color }}
                            title={marginTone(gm).label}
                          >
                            <span aria-hidden="true" className="mr-1 text-[0.65rem]">
                              {marginTone(gm).mark}
                            </span>
                            {gm.toFixed(1)}%
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <div className="flex items-center justify-end gap-1">
                            {showTrash ? (
                              <>
                                <button
                                  type="button"
                                  className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-accent"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    void restore(est);
                                  }}
                                >
                                  復元
                                </button>
                                <button
                                  type="button"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-danger"
                                  title="完全に削除"
                                  aria-label={`${nameOf(est)}を完全に削除`}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    purge(est);
                                  }}
                                >
                                  <TrashIcon />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-primary"
                                  title="見積を編集"
                                  aria-label={`${nameOf(est)}を編集`}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    navigate(`/estimates/${est.id}`);
                                  }}
                                >
                                  <PencilIcon />
                                </button>
                                <button
                                  type="button"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-danger"
                                  title="ゴミ箱へ移動"
                                  aria-label={`${nameOf(est)}をゴミ箱へ移動`}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    moveToTrash(est);
                                  }}
                                >
                                  <TrashIcon />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      <ImportExcelModal
        open={excelImportOpen}
        mode="new"
        onClose={() => setExcelImportOpen(false)}
        onConfirmed={(res) => {
          navigate("/estimates/new", {
            state: { title: res.suggestedTitle, imported: res },
          });
        }}
      />
    </div>
  );
}
