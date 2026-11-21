import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { estimateApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { BackIcon, PencilIcon, TrashIcon } from "../components/icons";
import { Logo } from "../components/Screen";
import { Alert, EmptyRow, errMsg } from "../components/ui";
import { formatLocalDate } from "../lib/format";
import type { EstimateListItemDto } from "../types";

const RECENT_COUNT = 10;
const yen = (n: number) => `¥${Math.round(n).toLocaleString("ja-JP")}`;
const nameOf = (e: EstimateListItemDto) => e.title || e.estimateName || "(無題)";

export default function HomePage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const [query, setQuery] = useState("");
  const [showTrash, setShowTrash] = useState(false);
  const [estimates, setEstimates] = useState<EstimateListItemDto[] | null>(null);
  const [trashed, setTrashed] = useState<EstimateListItemDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  // 通常の見積: 検索なしは直近 N 件、検索ありは全件から検索 (API 側)
  useEffect(() => {
    if (showTrash) return;
    const q = query.trim();
    const t = setTimeout(() => {
      estimateApi
        .list(q ? { q } : { recent: RECENT_COUNT })
        .then(setEstimates)
        .catch((e) => {
          setError(errMsg(e));
          setEstimates([]);
        });
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [query, showTrash, reload]);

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
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Logo />
          <div className="flex items-center gap-4">
            <span className="text-sm text-text-secondary">{user?.name}</span>
            <button
              type="button"
              onClick={logout}
              className="rounded border border-border px-3 py-1.5 text-xs text-text-secondary"
            >
              ログアウト
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        {/* Page title + actions */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-text">ホーム</h1>
            <p className="mt-0.5 text-sm text-text-secondary">直近の見積を確認・管理できます</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/bindings")}
              className="rounded-lg border-[1.5px] border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:bg-bg"
            >
              親見積紐付け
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
          <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
            <div>
              <h2 className="text-sm font-semibold text-text">{showTrash ? "ゴミ箱" : "最近の見積"}</h2>
              {showTrash && (
                <p className="mt-1 text-xs text-muted">削除した見積を復元、または完全に削除できます</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="見積名・取引先・担当者で検索"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-64 rounded-lg border border-border bg-bg px-3 py-2 text-xs text-text outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setShowTrash((v) => !v);
                  setQuery("");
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

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-bg">
                  {["見積番号", "見積名称", "宛先", "担当者", "最終更新日", "見積金額", "粗利率", "操作"].map((h) => (
                    <th
                      key={h}
                      className="whitespace-nowrap border-b border-border px-4 py-3 text-left text-xs font-medium text-muted"
                    >
                      {h}
                    </th>
                  ))}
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
                            className={`font-mono text-sm font-semibold ${
                              gm >= 50 ? "text-accent" : gm >= 45 ? "text-text" : "text-warning"
                            }`}
                          >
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
    </div>
  );
}
