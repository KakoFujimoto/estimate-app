import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { bindingApi, estimateApi } from "../api/endpoints";
import { Screen } from "../components/Screen";
import { Alert, Button, Card, EmptyRow, Field, Spinner, Td, Th, errMsg } from "../components/ui";
import { formatDateTime, formatYen, nz } from "../lib/format";
import type { BindingDetailDto, EstimateListItemDto } from "../types";

const todayStr = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const s = (v: string | null | undefined) => v ?? "";

export default function BindingEditorPage() {
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [estimates, setEstimates] = useState<EstimateListItemDto[]>([]);
  const [meta, setMeta] = useState<BindingDetailDto | null>(null);
  const [title, setTitle] = useState("");
  const [bindingNumber, setBindingNumber] = useState("");
  const [parentId, setParentId] = useState<number | null>(null);
  const [issueDate, setIssueDate] = useState(todayStr());
  const [dateOfExpiry, setDateOfExpiry] = useState(todayStr(30));
  const [remarks, setRemarks] = useState("");
  const [childIds, setChildIds] = useState<number[]>([]);
  const [toAdd, setToAdd] = useState<string>("");

  const apply = (d: BindingDetailDto) => {
    setMeta(d);
    setTitle(d.title);
    setBindingNumber(s(d.bindingNumber));
    setParentId(d.parentHeaderId);
    setIssueDate(s(d.issueDate));
    setDateOfExpiry(s(d.dateOfExpiry));
    setRemarks(s(d.remarks));
    setChildIds(d.children.map((c) => c.childHeaderId));
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      try {
        // only normal estimates can be parents / children (templates are rejected by the API)
        const list = await estimateApi.list();
        if (!alive) return;
        setEstimates(list);
        if (editId !== null) {
          const d = await bindingApi.get(editId);
          if (alive) apply(d);
        }
      } catch (e) {
        if (alive) setError(errMsg(e));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [editId]);

  const byId = useMemo(() => new Map(estimates.map((e) => [e.id, e])), [estimates]);
  const label = (e: EstimateListItemDto) =>
    `${e.estimateNumber ? e.estimateNumber + " " : ""}${e.title || e.estimateName || "(無題)"}`;

  const candidates = estimates.filter((e) => e.id !== parentId && !childIds.includes(e.id));

  const sums = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    let total = 0;
    for (const cid of childIds) {
      const e = byId.get(cid);
      if (e) {
        subtotal += e.subtotal;
        tax += e.taxAmount;
        total += e.total;
      }
    }
    return { subtotal, tax, total };
  }, [childIds, byId]);

  const move = (i: number, dir: -1 | 1) =>
    setChildIds((ids) => {
      const j = i + dir;
      if (j < 0 || j >= ids.length) return ids;
      const next = [...ids];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const save = async () => {
    setError(null);
    setNotice(null);
    if (!title.trim()) return setError("タイトルは必須です");
    if (parentId === null) return setError("親見積を選択してください");
    const dto = {
      title: title.trim(),
      bindingNumber: nz(bindingNumber),
      parentHeaderId: parentId,
      issueDate: nz(issueDate),
      dateOfExpiry: nz(dateOfExpiry),
      remarks: nz(remarks),
      children: childIds.map((cid, i) => ({ childHeaderId: cid, sortOrder: i })),
    };
    setSaving(true);
    try {
      if (editId === null) {
        const created = await bindingApi.create(dto);
        navigate(`/bindings/${created.id}`, { replace: true });
      } else {
        apply(await bindingApi.update(editId, dto));
        setNotice("保存しました");
      }
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const iconBtn = "rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-text-secondary disabled:opacity-40";

  return (
    <Screen
      title={editId === null ? "親見積紐付け 新規作成" : "親見積紐付け 編集"}
      backTo="/bindings"
      backLabel="← 一覧"
      maxWidth="max-w-5xl"
      right={
        <>
          {meta && (
            <span className="rounded bg-bg px-2 py-1 font-mono text-xs text-muted">
              {meta.bindingNumber ?? ""} ・ 更新 {formatDateTime(meta.updatedAt)}
            </span>
          )}
          <Button small onClick={() => void save()} disabled={saving || loading}>
            {saving ? "保存中..." : "保存"}
          </Button>
        </>
      }
    >
      {loading ? (
        <Spinner />
      ) : (
        <>
          {error && <Alert>{error}</Alert>}
          {notice && <Alert kind="success">{notice}</Alert>}

          <div className="mb-6 rounded-xl border border-border bg-surface p-6">
            <h2 className="mb-6 text-sm font-semibold text-text">基本情報</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="タイトル" required>
                <input maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} className="ui-input" />
              </Field>
              <Field label="紐付け番号">
                <input
                  maxLength={50}
                  value={bindingNumber}
                  placeholder="空欄で自動採番 (BND-yyyy-nnn)"
                  onChange={(e) => setBindingNumber(e.target.value)}
                  className="ui-input"
                />
              </Field>
              <Field label="親見積" required className="md:col-span-2">
                <select
                  value={parentId ?? ""}
                  onChange={(e) => {
                    const v = e.target.value ? Number(e.target.value) : null;
                    setParentId(v);
                    setChildIds((ids) => ids.filter((x) => x !== v));
                  }}
                  className="ui-input"
                >
                  <option value="">(選択してください)</option>
                  {estimates.map((e) => (
                    <option key={e.id} value={e.id}>
                      {label(e)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="発行日">
                <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="ui-input" />
              </Field>
              <Field label="有効期限">
                <input
                  type="date"
                  value={dateOfExpiry}
                  onChange={(e) => setDateOfExpiry(e.target.value)}
                  className="ui-input"
                />
              </Field>
              <Field label="備考 (100文字まで)" className="md:col-span-2">
                <textarea
                  rows={2}
                  maxLength={100}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="ui-input"
                />
              </Field>
            </div>
          </div>

          <Card
            flush
            title={`子見積 (${childIds.length})`}
            actions={
              <div className="flex items-center gap-2">
                <select
                  value={toAdd}
                  onChange={(e) => setToAdd(e.target.value)}
                  className="ui-input ui-input-sm w-72"
                >
                  <option value="">子見積を選択...</option>
                  {candidates.map((e) => (
                    <option key={e.id} value={e.id}>
                      {label(e)}
                    </option>
                  ))}
                </select>
                <Button
                  small
                  disabled={!toAdd}
                  onClick={() => {
                    setChildIds((ids) => [...ids, Number(toAdd)]);
                    setToAdd("");
                  }}
                >
                  追加
                </Button>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <Th className="w-12">#</Th>
                    <Th>見積番号</Th>
                    <Th>件名</Th>
                    <Th className="text-right">小計</Th>
                    <Th className="text-right">消費税</Th>
                    <Th className="text-right">合計</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {childIds.map((cid, i) => {
                    const e = byId.get(cid);
                    return (
                      <tr key={cid}>
                        <Td className="text-muted">{i + 1}</Td>
                        <Td className="font-mono text-xs text-muted">{e?.estimateNumber ?? "-"}</Td>
                        <Td>
                          <Link to={`/estimates/${cid}`} className="font-medium text-text hover:underline">
                            {e ? e.title || e.estimateName || "(無題)" : `#${cid}`}
                          </Link>
                        </Td>
                        <Td className="text-right font-mono">{formatYen(e?.subtotal)}</Td>
                        <Td className="text-right font-mono text-xs text-muted">{formatYen(e?.taxAmount)}</Td>
                        <Td className="text-right font-mono font-semibold">{formatYen(e?.total)}</Td>
                        <Td className="text-right">
                          <div className="flex justify-end gap-1">
                            <button type="button" className={iconBtn} disabled={i === 0} onClick={() => move(i, -1)}>
                              ↑
                            </button>
                            <button
                              type="button"
                              className={iconBtn}
                              disabled={i === childIds.length - 1}
                              onClick={() => move(i, 1)}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="rounded-lg border border-danger px-2.5 py-1.5 text-xs font-medium text-danger"
                              onClick={() => setChildIds((ids) => ids.filter((x) => x !== cid))}
                            >
                              外す
                            </button>
                          </div>
                        </Td>
                      </tr>
                    );
                  })}
                  {childIds.length === 0 && <EmptyRow colSpan={7} title="子見積が選択されていません" />}
                </tbody>
                {childIds.length > 0 && (
                  <tfoot>
                    <tr className="bg-accent-light font-semibold text-accent">
                      <Td className="border-t-2" />
                      <Td className="border-t-2" />
                      <Td className="border-t-2">合計 (子見積)</Td>
                      <Td className="border-t-2 text-right font-mono">{formatYen(sums.subtotal)}</Td>
                      <Td className="border-t-2 text-right font-mono">{formatYen(sums.tax)}</Td>
                      <Td className="border-t-2 text-right font-mono">{formatYen(sums.total)}</Td>
                      <Td className="border-t-2" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <p className="border-t border-border px-6 py-3 text-xs text-muted">
              ※ 金額は子見積から都度算出され、紐付け自体には保存されません。
            </p>
          </Card>
        </>
      )}
    </Screen>
  );
}
