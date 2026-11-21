import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { bindingApi } from "../api/endpoints";
import { PencilIcon, TrashIcon } from "../components/icons";
import { Screen } from "../components/Screen";
import { Alert, Badge, Button, Card, EmptyRow, Th, errMsg } from "../components/ui";
import { formatDate, formatYen } from "../lib/format";
import type { BindingListItemDto } from "../types";

export default function BindingsPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<BindingListItemDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await bindingApi.list());
    } catch (e) {
      setError(errMsg(e));
      setRows([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (b: BindingListItemDto) => {
    if (!window.confirm(`「${b.title}」を削除しますか？\n(親・子の見積自体は削除されません)`)) return;
    setError(null);
    setNotice(null);
    try {
      await bindingApi.remove(b.id);
      setNotice("削除しました");
      await load();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const cell = "whitespace-nowrap px-4 py-4";

  return (
    <Screen
      title="親見積紐付け"
      maxWidth="max-w-6xl"
      right={
        <Button small onClick={() => navigate("/bindings/new")}>
          + 新規紐付け
        </Button>
      }
    >
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-text">親見積紐付け</h2>
        <p className="mt-0.5 text-sm text-text-secondary">
          親見積に子見積を束ねた「合体見積」(ビル1棟の工事見積など) を管理します
        </p>
      </div>

      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      <Card flush title="紐付け一覧">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <Th>紐付け番号</Th>
                <Th>タイトル</Th>
                <Th>親見積</Th>
                <Th>子見積</Th>
                <Th>発行日</Th>
                <Th>有効期限</Th>
                <Th className="text-right">小計</Th>
                <Th className="text-right">消費税</Th>
                <Th className="text-right">合計</Th>
                <Th className="text-right">操作</Th>
              </tr>
            </thead>
            <tbody>
              {rows === null ? (
                <EmptyRow colSpan={10} title="読み込み中..." />
              ) : rows.length === 0 ? (
                <EmptyRow colSpan={10} title="親見積紐付けがありません" hint="「+ 新規紐付け」から作成できます" />
              ) : (
                rows.map((b) => (
                  <tr
                    key={b.id}
                    className="cursor-pointer border-t border-border transition-colors hover:bg-bg"
                    onClick={() => navigate(`/bindings/${b.id}`)}
                  >
                    <td className={`${cell} font-mono text-xs text-muted`}>{b.bindingNumber ?? "-"}</td>
                    <td className="max-w-xs px-4 py-4">
                      <div className="truncate text-sm font-medium text-text">{b.title}</div>
                    </td>
                    <td className="max-w-xs px-4 py-4">
                      <Link
                        to={`/estimates/${b.parentHeaderId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="block truncate text-sm text-accent hover:underline"
                      >
                        {b.parentHeaderTitle ?? `#${b.parentHeaderId}`}
                      </Link>
                    </td>
                    <td className={cell}>
                      <Badge tone="accent">{b.childCount} 件</Badge>
                    </td>
                    <td className={`${cell} font-mono text-xs text-muted`}>{formatDate(b.issueDate)}</td>
                    <td className={`${cell} font-mono text-xs text-muted`}>{formatDate(b.dateOfExpiry)}</td>
                    <td className={`${cell} text-right font-mono text-sm text-text`}>{formatYen(b.subtotal)}</td>
                    <td className={`${cell} text-right font-mono text-xs text-muted`}>{formatYen(b.taxAmount)}</td>
                    <td className={`${cell} text-right font-mono text-sm font-semibold text-text`}>
                      {formatYen(b.total)}
                    </td>
                    <td className={cell}>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-primary"
                          title="編集"
                          aria-label={`${b.title}を編集`}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/bindings/${b.id}`);
                          }}
                        >
                          <PencilIcon />
                        </button>
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-danger"
                          title="削除"
                          aria-label={`${b.title}を削除`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void remove(b);
                          }}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </Screen>
  );
}
