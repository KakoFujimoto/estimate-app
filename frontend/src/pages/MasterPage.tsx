import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { estimateApi, masterApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { GripIcon, PencilIcon } from "../components/icons";
import { Screen } from "../components/Screen";
import { Alert, Badge, Button, Card, EmptyRow, Field, Spinner, TabBar, Td, Th, errMsg } from "../components/ui";
import { rowsFromDetail, rowsToInput } from "../lib/estimateTree";
import { nz } from "../lib/format";
import type {
  CompanyDto,
  EstimateDetailDto,
  EstimateListItemDto,
  EstimateWriteDto,
  UserDto,
} from "../types";

type Tab = "company" | "employees" | "templates" | "units" | "constructionTypes" | "constructionSites";

const TABS: { key: Tab; label: string }[] = [
  { key: "company", label: "自社情報" },
  { key: "employees", label: "社員情報" },
  { key: "templates", label: "テンプレート" },
  { key: "constructionTypes", label: "工事種類" },
  { key: "constructionSites", label: "工事場所" },
  { key: "units", label: "単位" },
];

interface TabProps {
  isAdmin: boolean;
  setError: (m: string | null) => void;
  setNotice: (m: string | null) => void;
}

export default function MasterPage() {
  const { user } = useAuth();
  const isAdmin = !!user?.isAdministrator;
  const [tab, setTab] = useState<Tab>("company");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const ctx = { isAdmin, setError, setNotice };

  return (
    <Screen
      title="マスタ管理"
      tabs={
        <TabBar
          tabs={TABS}
          value={tab}
          onChange={(t) => {
            setTab(t);
            setError(null);
            setNotice(null);
          }}
        />
      }
    >
      {!isAdmin && <p className="mb-4 text-xs text-muted">閲覧のみ (編集は管理者のみ可能です)</p>}
      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}
      {tab === "company" && <CompanyTab {...ctx} />}
      {tab === "employees" && <EmployeesTab {...ctx} selfId={user?.id ?? 0} />}
      {tab === "templates" && <TemplatesTab {...ctx} />}
      {tab === "constructionTypes" && <ConstructionTypesTab {...ctx} />}
      {tab === "constructionSites" && <ConstructionSitesTab {...ctx} />}
      {tab === "units" && <UnitsTab {...ctx} />}
    </Screen>
  );
}

/** データ変更 → 通知 → 再読込 の共通処理 */
function useRunner(setError: TabProps["setError"], setNotice: TabProps["setNotice"], reload: () => unknown) {
  return async (fn: () => Promise<unknown>, msg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      await reload();
      return true;
    } catch (e) {
      setError(errMsg(e));
      return false;
    }
  };
}

// ------------------------------------------------------------------ company
function ImageSlot({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-text-secondary">{label}</label>
      <div className="flex h-[120px] flex-col items-center justify-center overflow-hidden rounded-lg border-[1.5px] border-dashed border-border bg-bg text-muted">
        {value ? (
          <img src={value} alt={label} className="max-h-full max-w-full object-contain" />
        ) : (
          <>
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="mb-2 opacity-50"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            <span className="text-xs">{hint}</span>
            <span className="mt-1 text-xs">PNG / JPG / SVG</span>
          </>
        )}
      </div>
      <input
        value={value}
        maxLength={100}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder="画像URL (https://...)"
        className="ui-input ui-input-sm mt-2"
      />
    </div>
  );
}

function CompanyTab({ isAdmin, setError, setNotice }: TabProps) {
  const [c, setC] = useState<CompanyDto | null>(null);
  useEffect(() => {
    masterApi.company().then(setC).catch((e) => setError(errMsg(e)));
  }, [setError]);
  if (!c) return <Spinner />;

  const val = (k: keyof CompanyDto) => (c[k] as string | null) ?? "";
  const set = (k: keyof CompanyDto, v: string) => setC({ ...c, [k]: v });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const saved = await masterApi.updateCompany({
        ...c,
        name: nz(c.name),
        postalCode: nz(c.postalCode),
        address: nz(c.address),
        tel: nz(c.tel),
        fax: nz(c.fax),
        invoiceNumber: nz(c.invoiceNumber),
        sealUrl: nz(c.sealUrl),
        logoUrl: nz(c.logoUrl),
      });
      setC(saved);
      setNotice("自社情報を保存しました");
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const input = (label: string, k: keyof CompanyDto, max: number, placeholder?: string) => (
    <Field label={label}>
      <input
        maxLength={max}
        disabled={!isAdmin}
        placeholder={placeholder}
        value={typeof c[k] === "string" || c[k] === null ? val(k) : ""}
        onChange={(e) => set(k, e.target.value)}
        className="ui-input"
      />
    </Field>
  );

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl rounded-xl border border-border bg-surface p-6">
      <h2 className="mb-6 text-sm font-semibold text-text">自社情報</h2>
      <div className="flex flex-col gap-5">
        {input("名称", "name", 50)}
        <div className="grid grid-cols-3 gap-4">
          {input("郵便番号", "postalCode", 8, "000-0000")}
          <div className="col-span-2">{input("住所", "address", 100)}</div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {input("TEL", "tel", 20)}
          {input("FAX", "fax", 20)}
        </div>
        {input("適格請求書発行事業者登録番号", "invoiceNumber", 14, "T + 13桁の数字")}
        <div className="mt-2 grid grid-cols-2 gap-4">
          <ImageSlot
            label="印影イメージ"
            hint="画像URLを指定"
            value={val("sealUrl")}
            disabled={!isAdmin}
            onChange={(v) => set("sealUrl", v)}
          />
          <ImageSlot
            label="ロゴイメージ"
            hint="画像URLを指定"
            value={val("logoUrl")}
            disabled={!isAdmin}
            onChange={(v) => set("logoUrl", v)}
          />
        </div>
      </div>
      {isAdmin && (
        <div className="mt-8 flex justify-end">
          <Button type="submit" className="px-5">
            保存
          </Button>
        </div>
      )}
    </form>
  );
}

// ---------------------------------------------------------------- employees
interface UserForm {
  id: number | null;
  loginId: string;
  password: string;
  name: string;
  phoneNumber: string;
  isAdministrator: boolean;
}
const blankUser: UserForm = { id: null, loginId: "", password: "", name: "", phoneNumber: "", isAdministrator: false };

function EmployeesTab({ isAdmin, setError, setNotice, selfId }: TabProps & { selfId: number }) {
  const [rows, setRows] = useState<UserDto[] | null>(null);
  const [form, setForm] = useState<UserForm | null>(null);

  const load = useCallback(() => masterApi.users().then(setRows).catch((e) => setError(errMsg(e))), [setError]);
  useEffect(() => {
    void load();
  }, [load]);
  const run = useRunner(setError, setNotice, load);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const dto = {
      loginId: form.loginId.trim(),
      password: nz(form.password),
      name: form.name.trim(),
      phoneNumber: nz(form.phoneNumber),
      isAdministrator: form.isAdministrator,
    };
    const ok = await run(
      () => (form.id === null ? masterApi.createUser(dto) : masterApi.updateUser(form.id, dto)),
      form.id === null ? "社員を登録しました" : "社員情報を更新しました",
    );
    if (ok) setForm(null);
  };

  const remove = (u: UserDto) => {
    if (!window.confirm(`社員「${u.name}」を削除しますか?`)) return;
    void run(() => masterApi.deleteUser(u.id), "削除しました").then(() => setForm(null));
  };

  if (!rows) return <Spinner />;
  return (
    <>
      <Card
        title="社員情報"
        description="編集は管理者のみ可能です"
        flush
        actions={
          isAdmin && (
            <Button small onClick={() => setForm({ ...blankUser })}>
              + 新規登録
            </Button>
          )
        }
      >
        <table className="w-full text-sm">
          <thead>
            <tr>
              <Th>氏名</Th>
              <Th>ログインID</Th>
              <Th>電話番号</Th>
              <Th>権限</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className="odd:bg-surface even:bg-bg">
                <Td>
                  <div className="flex items-center gap-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">
                      {u.name[0]}
                    </div>
                    <span className="font-medium text-text">
                      {u.name}
                      {u.id === selfId && (
                        <span className="ml-2 rounded bg-accent-light px-1.5 py-0.5 text-xs text-accent">あなた</span>
                      )}
                    </span>
                  </div>
                </Td>
                <Td className="font-mono text-[0.8rem] text-text-secondary">{u.loginId}</Td>
                <Td className="text-text-secondary">{u.phoneNumber ?? "-"}</Td>
                <Td>{u.isAdministrator ? <Badge tone="primary">管理者</Badge> : <Badge tone="muted">一般</Badge>}</Td>
                <Td className="text-right">
                  {isAdmin && (
                    <button
                      type="button"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary"
                      title={`${u.name}を編集`}
                      aria-label={`${u.name}を編集`}
                      onClick={() =>
                        setForm({
                          id: u.id,
                          loginId: u.loginId,
                          password: "",
                          name: u.name,
                          phoneNumber: u.phoneNumber ?? "",
                          isAdministrator: u.isAdministrator,
                        })
                      }
                    >
                      <PencilIcon />
                    </button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {form && (
        <Card title={form.id === null ? "社員の新規登録" : "社員情報の編集"} className="mt-4">
          <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
            <Field label="氏名" required>
              <input
                required
                maxLength={50}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="ui-input"
              />
            </Field>
            <Field label="ログインID" required>
              <input
                required
                maxLength={20}
                value={form.loginId}
                onChange={(e) => setForm({ ...form, loginId: e.target.value })}
                className="ui-input"
              />
            </Field>
            <Field label={form.id === null ? "パスワード" : "パスワード (変更する場合のみ)"} required={form.id === null}>
              <input
                type="password"
                required={form.id === null}
                minLength={4}
                maxLength={72}
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="ui-input"
              />
            </Field>
            <Field label="電話番号">
              <input
                maxLength={20}
                value={form.phoneNumber}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                className="ui-input"
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-text-secondary md:col-span-2">
              <input
                type="checkbox"
                checked={form.isAdministrator}
                disabled={form.id === selfId}
                onChange={(e) => setForm({ ...form, isAdministrator: e.target.checked })}
                className="accent-primary"
              />
              管理者権限
            </label>
            <div className="flex items-center gap-3 border-t border-border pt-4 md:col-span-2">
              {form.id !== null && form.id !== selfId && (
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => {
                    const u = rows.find((r) => r.id === form.id);
                    if (u) remove(u);
                  }}
                >
                  削除
                </Button>
              )}
              <div className="ml-auto flex gap-3">
                <Button type="button" variant="outline" onClick={() => setForm(null)}>
                  キャンセル
                </Button>
                <Button type="submit" className="px-5">
                  保存
                </Button>
              </div>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------- templates
/** テンプレート = 「テンプレートとして扱う」見積表紙。名称変更は表紙タイトルの更新 */
const toWriteDto = (d: EstimateDetailDto, title: string): EstimateWriteDto => ({
  title,
  addressName: d.addressName,
  personInChargeId: d.personInChargeId,
  constructionStartDate: d.constructionStartDate,
  constructionEndDate: d.constructionEndDate,
  estimateNumber: d.estimateNumber,
  estimateName: d.estimateName,
  estimateAddress: d.estimateAddress,
  issueDate: d.issueDate,
  dateOfExpiry: d.dateOfExpiry,
  isTemplate: true,
  remarks: d.remarks,
  companyAddress: d.companyAddress,
  companyPostalCode: d.companyPostalCode,
  companySealUrl: d.companySealUrl,
  companyLogoUrl: d.companyLogoUrl,
  companyInvoiceNumber: d.companyInvoiceNumber,
  contingencyCostRate: d.contingencyCostRate,
  items: rowsToInput(rowsFromDetail(d)),
});

const emptyTemplate = (title: string): EstimateWriteDto => ({
  title,
  addressName: null,
  personInChargeId: null,
  constructionStartDate: null,
  constructionEndDate: null,
  estimateNumber: null,
  estimateName: null,
  estimateAddress: null,
  issueDate: null,
  dateOfExpiry: null,
  isTemplate: true,
  remarks: null,
  companyAddress: null,
  companyPostalCode: null,
  companySealUrl: null,
  companyLogoUrl: null,
  companyInvoiceNumber: null,
  contingencyCostRate: null,
  items: [],
});

const tplName = (t: EstimateListItemDto) => t.title || t.estimateName || "";

function TemplatesTab({ isAdmin, setError, setNotice }: TabProps) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<EstimateListItemDto[] | null>(null);
  const [company, setCompany] = useState<CompanyDto | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    try {
      const [list, c] = await Promise.all([estimateApi.templates(), masterApi.company()]);
      setRows(list);
      setCompany(c);
    } catch (e) {
      setError(errMsg(e));
    }
  }, [setError]);
  useEffect(() => {
    void load();
  }, [load]);
  const run = useRunner(setError, setNotice, load);

  const defaultId = company?.defaultTemplateHeaderId ?? null;
  const effectiveDefault = rows?.find((t) => t.id === defaultId)?.id ?? null;

  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    const ok = await run(() => estimateApi.create(emptyTemplate(name)), `テンプレート「${name}」を追加しました`);
    if (ok) {
      setNewName("");
      setAdding(false);
    }
  };

  const rename = async (t: EstimateListItemDto) => {
    const name = (drafts[t.id] ?? tplName(t)).trim();
    setDrafts(({ [t.id]: _drop, ...rest }) => rest);
    if (!name || name === tplName(t)) return;
    await run(async () => estimateApi.update(t.id, toWriteDto(await estimateApi.get(t.id), name)), "名称を変更しました");
  };

  const remove = (t: EstimateListItemDto) => {
    if (!window.confirm(`テンプレート「${tplName(t)}」を削除しますか？`)) return;
    void run(() => estimateApi.remove(t.id), "削除しました");
  };

  if (!rows) return <Spinner />;
  return (
    <Card
      title="テンプレート一覧"
      description="新規見積作成時に使用するテンプレートを管理します"
      flush
      actions={
        isAdmin && (
          <Button small onClick={() => setAdding(true)}>
            + 新規追加
          </Button>
        )
      }
    >
      {adding && (
        <div className="flex items-center gap-3 border-b border-border bg-accent-light px-6 py-3">
          <input
            autoFocus
            value={newName}
            maxLength={50}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void add();
              if (e.key === "Escape") setAdding(false);
            }}
            placeholder="テンプレート名を入力"
            className="ui-input flex-1 py-2"
          />
          <Button small onClick={() => void add()} className="py-2">
            追加
          </Button>
          <Button small variant="outline" onClick={() => setAdding(false)} className="py-2">
            キャンセル
          </Button>
        </div>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr>
            <Th>テンプレート名</Th>
            <Th>デフォルト</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id} className="odd:bg-surface even:bg-bg">
              <Td>
                <input
                  value={drafts[t.id] ?? tplName(t)}
                  maxLength={50}
                  disabled={!isAdmin}
                  onChange={(e) => setDrafts((d) => ({ ...d, [t.id]: e.target.value }))}
                  onBlur={() => void rename(t)}
                  onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                  className="ui-input max-w-sm py-2"
                />
              </Td>
              <Td>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
                  <input
                    type="radio"
                    name="default-template"
                    checked={effectiveDefault === t.id}
                    disabled={!isAdmin || !company}
                    onChange={() => {
                      if (!company) return;
                      void run(
                        () => masterApi.updateCompany({ ...company, defaultTemplateHeaderId: t.id }),
                        "デフォルトテンプレートを更新しました",
                      );
                    }}
                    className="accent-primary"
                  />
                  デフォルトにする
                </label>
              </Td>
              <Td className="text-right">
                <div className="flex justify-end gap-2">
                  <Button small variant="outline" onClick={() => navigate(`/estimates/${t.id}`)}>
                    内容を編集
                  </Button>
                  {isAdmin && (
                    <Button small variant="danger" onClick={() => remove(t)}>
                      削除
                    </Button>
                  )}
                </div>
              </Td>
            </tr>
          ))}
          {rows.length === 0 && <EmptyRow colSpan={3} title="テンプレートがありません" />}
        </tbody>
      </table>
    </Card>
  );
}

// -------------------------------------------------------- named masters (単位 / 工事種類 / 工事場所)
type NamedMaster = { id: number; name: string | null };

function NamedMasterTab({
  isAdmin,
  setError,
  setNotice,
  title,
  description,
  placeholder,
  emptyTitle,
  loadRows,
  createRow,
  updateRow,
  deleteRow,
  reorderRows,
}: TabProps & {
  title: string;
  description: string;
  placeholder: string;
  emptyTitle: string;
  loadRows: () => Promise<NamedMaster[]>;
  createRow: (name: string) => Promise<unknown>;
  updateRow: (id: number, name: string) => Promise<unknown>;
  deleteRow: (id: number) => Promise<unknown>;
  /** 並び順の保存。先頭から順に全 id を渡す */
  reorderRows: (ids: number[]) => Promise<unknown>;
}) {
  const [rows, setRows] = useState<NamedMaster[] | null>(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [reordering, setReordering] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | null>(null);

  const load = useCallback(
    () => loadRows().then(setRows).catch((e) => setError(errMsg(e))),
    [loadRows, setError],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const run = useRunner(setError, setNotice, load);

  if (!rows) return <Spinner />;

  // 並び替えは管理者のみ。名称編集中・保存中は行がずれないよう無効化する
  const canReorder = isAdmin && !editing && !reordering;

  /** 画面を先に並べ替え、サーバへ保存する。失敗時はサーバの並びに戻す */
  const applyOrder = async (next: NamedMaster[]) => {
    setRows(next);
    setReordering(true);
    setError(null);
    setNotice(null);
    try {
      await reorderRows(next.map((r) => r.id));
    } catch (e) {
      setError(errMsg(e));
      await load();
    } finally {
      setReordering(false);
    }
  };

  const move = (from: number, to: number) => {
    if (!canReorder || from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return;
    const next = [...rows];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    void applyOrder(next);
  };

  const endDrag = () => {
    setDragId(null);
    setOverId(null);
  };

  return (
    <Card title={title} description={description} flush>
      {isAdmin && (
        <form
          className="flex items-center gap-3 border-b border-border bg-accent-light px-6 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            void run(() => createRow(name.trim()), "追加しました").then(() => setName(""));
          }}
        >
          <input
            maxLength={100}
            placeholder={placeholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="ui-input max-w-xs py-2"
          />
          <Button small type="submit" className="py-2">
            追加
          </Button>
        </form>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr>
            <Th className={isAdmin ? "w-44" : "w-24"}>並び順</Th>
            <Th>名称</Th>
            {isAdmin && <Th />}
          </tr>
        </thead>
        <tbody>
          {rows.map((u, i) => (
            <tr
              key={u.id}
              draggable={canReorder}
              onDragStart={(e) => {
                setDragId(u.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(u.id));
              }}
              onDragOver={(e) => {
                if (dragId === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (overId !== u.id) setOverId(u.id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = rows.findIndex((r) => r.id === dragId);
                endDrag();
                move(from, i);
              }}
              onDragEnd={endDrag}
              className={`${dragId === u.id ? "opacity-40" : ""} ${
                dragId !== null && overId === u.id && dragId !== u.id
                  ? "bg-accent-light"
                  : "odd:bg-surface even:bg-bg"
              }`}
            >
              <Td className="font-mono text-xs text-text-secondary">
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <span
                      className={`inline-flex ${canReorder ? "cursor-grab active:cursor-grabbing" : "opacity-40"}`}
                      title={canReorder ? "ドラッグして並び替え" : undefined}
                      aria-hidden="true"
                    >
                      <GripIcon />
                    </span>
                  )}
                  <span className="inline-block w-6 text-right tabular-nums">{i + 1}</span>
                  {isAdmin && (
                    <div className="ml-1 inline-flex overflow-hidden rounded border border-border bg-surface">
                      <button
                        type="button"
                        disabled={!canReorder || i === 0}
                        onClick={() => move(i, i - 1)}
                        title="上へ移動"
                        aria-label={`${u.name}を上へ移動`}
                        className="flex h-7 w-7 items-center justify-center text-text-secondary transition-colors hover:bg-bg hover:text-text disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-text-secondary"
                      >
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M4 10l4-4 4 4" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={!canReorder || i === rows.length - 1}
                        onClick={() => move(i, i + 1)}
                        title="下へ移動"
                        aria-label={`${u.name}を下へ移動`}
                        className="flex h-7 w-7 items-center justify-center border-l border-border text-text-secondary transition-colors hover:bg-bg hover:text-text disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-text-secondary"
                      >
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M4 6l4 4 4-4" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              </Td>
              <Td>
                {editing?.id === u.id ? (
                  <input
                    autoFocus
                    maxLength={100}
                    value={editing.name}
                    onChange={(e) => setEditing({ id: u.id, name: e.target.value })}
                    className="ui-input max-w-xs py-2"
                  />
                ) : (
                  u.name
                )}
              </Td>
              {isAdmin && (
                <Td className="text-right">
                  <div className="flex justify-end gap-2">
                    {editing?.id === u.id ? (
                      <>
                        <Button
                          small
                          onClick={() =>
                            void run(() => updateRow(u.id, editing.name.trim()), "更新しました").then(() =>
                              setEditing(null),
                            )
                          }
                        >
                          保存
                        </Button>
                        <Button small variant="outline" onClick={() => setEditing(null)}>
                          取消
                        </Button>
                      </>
                    ) : (
                      <Button small variant="outline" onClick={() => setEditing({ id: u.id, name: u.name ?? "" })}>
                        編集
                      </Button>
                    )}
                    <Button
                      small
                      variant="danger"
                      onClick={() =>
                        window.confirm(`${title}「${u.name}」を削除しますか?`) &&
                        void run(() => deleteRow(u.id), "削除しました")
                      }
                    >
                      削除
                    </Button>
                  </div>
                </Td>
              )}
            </tr>
          ))}
          {rows.length === 0 && <EmptyRow colSpan={isAdmin ? 3 : 2} title={emptyTitle} />}
        </tbody>
      </table>
    </Card>
  );
}

function UnitsTab(props: TabProps) {
  return (
    <NamedMasterTab
      {...props}
      title="単位"
      description="明細で選択できる単位を管理します"
      placeholder="新しい単位 (例: m2)"
      emptyTitle="単位がありません"
      loadRows={masterApi.units}
      createRow={(name) => masterApi.createUnit({ name })}
      updateRow={(id, name) => masterApi.updateUnit(id, { name })}
      deleteRow={masterApi.deleteUnit}
      reorderRows={masterApi.reorderUnits}
    />
  );
}

function ConstructionTypesTab(props: TabProps) {
  return (
    <NamedMasterTab
      {...props}
      title="工事種類"
      description="明細の工事種類コンボで選択できる項目を管理します。見積保存時の新規入力も自動登録されます"
      placeholder="新しい工事種類 (例: 電気工事)"
      emptyTitle="工事種類がありません"
      loadRows={masterApi.constructionTypes}
      createRow={(name) => masterApi.createConstructionType({ name })}
      updateRow={(id, name) => masterApi.updateConstructionType(id, { name })}
      deleteRow={masterApi.deleteConstructionType}
      reorderRows={masterApi.reorderConstructionTypes}
    />
  );
}

function ConstructionSitesTab(props: TabProps) {
  return (
    <NamedMasterTab
      {...props}
      title="工事場所"
      description="明細の工事場所コンボで選択できる項目を管理します。見積保存時の新規入力も自動登録されます"
      placeholder="新しい工事場所 (例: キッチン)"
      emptyTitle="工事場所がありません"
      loadRows={masterApi.constructionSites}
      createRow={(name) => masterApi.createConstructionSite({ name })}
      updateRow={(id, name) => masterApi.updateConstructionSite(id, { name })}
      deleteRow={masterApi.deleteConstructionSite}
      reorderRows={masterApi.reorderConstructionSites}
    />
  );
}
