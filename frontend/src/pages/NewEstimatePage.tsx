import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { estimateApi, masterApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { BackButton } from "../components/ui";
import { UserMenu } from "../components/Screen";
import { EstimateItemsGrid } from "../components/EstimateItemsGrid";
import { ImportEstimateModal } from "../components/ImportEstimateModal";
import { AddDiscountModal } from "../components/AddDiscountModal";
import { ImportExcelModal } from "../components/ImportExcelModal";
import {
  addChild,
  addRoot,
  calcTotals,
  depthMap,
  emptyRow,
  insertSibling,
  lineAmount,
  lineCost,
  labelKeys,
  moveBlockRelative,
  recalcPrice,
  rollupAmounts,
  removeBlock,
  rowsFromDetailAsNew,
  rowsFromEstimateAsGroup,
  rowsToInput,
} from "../lib/estimateTree";
import { rowsFromDetail } from "../lib/estimateTree";
import type { LineRow } from "../lib/estimateTree";
import { formatYen, marginTone, nz, toNumOrNull } from "../lib/format";
import { TAX_RATE_OPTIONS, taxRateLabel } from "../lib/taxRates";
import type { EstimateDetailDto, ImportExcelResultDto, UnitDto, UserDto } from "../types";

type Tab = "basic" | "items" | "settings";

interface Basic {
  title: string;
  addressName: string;
  personInChargeId: number | null;
  estimateNumber: string;
  estimateName: string;
  estimateAddress: string;
  issueDate: string;
  dateOfExpiry: string;
  constructionStartDate: string;
  constructionEndDate: string;
  remarks: string;
}

interface Settings {
  isTemplate: boolean;
  /** UI非表示。既存データの保持用 */
  contingencyCostRate: number | null;
  companyAddress: string;
  companyPostalCode: string;
  companyInvoiceNumber: string;
  companySealUrl: string;
  companyLogoUrl: string;
}

/** 列幅: 全角≈1em / 半角≈1ch。余白・矢印分を含む */
const NAME_COL_WIDTH = "10em"; // 全角10文字
const WORK_COL_WIDTH = "8.5em"; // 全角7文字 + 矢印
const MEMO_COL_WIDTH = "16em"; // 項目名・数量を狭めた分を備考へ
/** 半角5文字分の入力＋セル余白（スピンはCSSで非表示） */
const QTY_COL_WIDTH = "calc(5ch + 1.25rem)";
/** 全角3文字 + セレクト矢印 + セル余白 */
const UNIT_COL_WIDTH = "calc(3em + 2rem)";

const LINE_COLUMNS: {
  label: string;
  width?: string | number;
  minWidth?: string | number;
}[] = [
  { label: "", width: 56, minWidth: 56 },
  { label: "項目名", width: NAME_COL_WIDTH, minWidth: NAME_COL_WIDTH },
  { label: "工事種類", width: WORK_COL_WIDTH, minWidth: WORK_COL_WIDTH },
  { label: "工事場所", width: WORK_COL_WIDTH, minWidth: WORK_COL_WIDTH },
  { label: "摘要", width: "8.5em", minWidth: "8.5em" },
  { label: "備考", width: MEMO_COL_WIDTH, minWidth: MEMO_COL_WIDTH },
  { label: "数量", width: QTY_COL_WIDTH, minWidth: QTY_COL_WIDTH },
  { label: "単位", width: UNIT_COL_WIDTH, minWidth: UNIT_COL_WIDTH },
  { label: "原単価", minWidth: 72 },
  { label: "原価", minWidth: 72 },
  { label: "見積単価", minWidth: 72 },
  { label: "見積価格", minWidth: 80 },
  { label: "粗利率", minWidth: 56 },
  { label: "税率", minWidth: 64 },
  // 行ホバー時の挿入ボタンを右端に浮かせるための幅0アンカー列
  { label: "", width: 0, minWidth: 0 },
];
const ACTION_COL_INDEX = LINE_COLUMNS.length - 1;

const todayStr = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};
const s = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "エラーが発生しました");

/**
 * コンテナ内をマウスドラッグでスクロールできるようにするフック。
 * フォーム入力・ボタン・並び替えハンドル上のドラッグは妨げない。
 */
function useDragScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [dragging, setDragging] = useState(false);
  const state = useRef({
    down: false,
    moved: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      const s = state.current;
      const el = ref.current;
      if (!s.down || !el) return;
      const dx = s.startX - event.clientX;
      const dy = s.startY - event.clientY;
      if (!s.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      if (!s.moved) {
        s.moved = true;
        setDragging(true);
      }
      event.preventDefault();
      el.scrollLeft = s.scrollLeft + dx;
      el.scrollTop = s.scrollTop + dy;
    };

    const onMouseUp = () => {
      if (!state.current.down) return;
      state.current.down = false;
      setDragging(false);
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  const onMouseDown = (event: ReactMouseEvent<T>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, button, a, label, [draggable="true"]')) {
      return;
    }
    const el = ref.current;
    if (!el) return;
    state.current = {
      down: true,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
  };

  const onClickCapture = (event: ReactMouseEvent<T>) => {
    if (state.current.moved) {
      event.preventDefault();
      event.stopPropagation();
      state.current.moved = false;
    }
  };

  return { ref, dragging, onMouseDown, onClickCapture };
}

export default function NewEstimatePage() {
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  // 新規見積セットアップ画面 / Excel取込から渡される初期値
  const setup =
    (location.state as {
      title?: string;
      templateId?: number | null;
      imported?: ImportExcelResultDto | null;
    } | null) ?? null;
  const { user } = useAuth();

  const [tab, setTab] = useState<Tab>("basic");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [excelImportOpen, setExcelImportOpen] = useState(false);
  const [focusRowKey, setFocusRowKey] = useState<number | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [previewingPdf, setPreviewingPdf] = useState(false);

  const [units, setUnits] = useState<UnitDto[]>([]);
  const [workTypes, setWorkTypes] = useState<string[]>([]);
  const [workPlaces, setWorkPlaces] = useState<string[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [defaultTaxRate, setDefaultTaxRate] = useState(10);

  const reloadConstructionMasters = useCallback(async () => {
    const [types, sites] = await Promise.all([
      masterApi.constructionTypes(),
      masterApi.constructionSites(),
    ]);
    setWorkTypes(types.map((t) => t.name).filter((n): n is string => !!n));
    setWorkPlaces(sites.map((s) => s.name).filter((n): n is string => !!n));
  }, []);

  const [basic, setBasic] = useState<Basic>({
    title: "",
    addressName: "",
    personInChargeId: user?.id ?? null,
    estimateNumber: "",
    estimateName: "",
    estimateAddress: "",
    issueDate: todayStr(),
    dateOfExpiry: todayStr(30),
    constructionStartDate: "",
    constructionEndDate: "",
    remarks: "",
  });
  const [settings, setSettings] = useState<Settings>({
    isTemplate: params.get("template") === "1",
    contingencyCostRate: null,
    companyAddress: "",
    companyPostalCode: "",
    companyInvoiceNumber: "",
    companySealUrl: "",
    companyLogoUrl: "",
  });
  const [rows, setRows] = useState<LineRow[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [draggedKey, setDraggedKey] = useState<number | null>(null);
  const [dragTarget, setDragTarget] = useState<{ key: number; position: "before" | "after" } | null>(
    null,
  );
  const nextKey = useRef(-1);
  const dragScroll = useDragScroll<HTMLDivElement>();

  const defaultUnit = units[0]?.id ?? null;

  /** asNew: テンプレートなどを元に「未保存の新規見積」として展開する */
  const apply = (d: EstimateDetailDto, asNew = false) => {
    setBasic({
      title: s(d.title),
      addressName: s(d.addressName),
      personInChargeId: d.personInChargeId,
      estimateNumber: s(d.estimateNumber),
      estimateName: s(d.estimateName),
      estimateAddress: s(d.estimateAddress),
      issueDate: s(d.issueDate),
      dateOfExpiry: s(d.dateOfExpiry),
      constructionStartDate: s(d.constructionStartDate),
      constructionEndDate: s(d.constructionEndDate),
      remarks: s(d.remarks),
    });
    setSettings({
      isTemplate: d.isTemplate,
      contingencyCostRate: d.contingencyCostRate,
      companyAddress: s(d.companyAddress),
      companyPostalCode: s(d.companyPostalCode),
      companyInvoiceNumber: s(d.companyInvoiceNumber),
      companySealUrl: s(d.companySealUrl),
      companyLogoUrl: s(d.companyLogoUrl),
    });
    if (asNew) {
      const copied = rowsFromDetailAsNew(d);
      setRows(copied);
      nextKey.current = -(copied.length + 1);
      setBasic((b) => ({
        ...b,
        estimateNumber: "",
        issueDate: todayStr(),
        dateOfExpiry: todayStr(30),
        personInChargeId: user?.id ?? b.personInChargeId,
      }));
      setSettings((x) => ({ ...x, isTemplate: false }));
    } else {
      setRows(rowsFromDetail(d));
    }
    setSelected(new Set());
  };

  useEffect(() => {
    let alive = true;
    rebaseline.current = true;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const [u, us, types, sites] = await Promise.all([
          masterApi.units(),
          masterApi.users(),
          masterApi.constructionTypes(),
          masterApi.constructionSites(),
        ]);
        if (!alive) return;
        setUnits(u);
        setUsers(us);
        setWorkTypes(types.map((t) => t.name).filter((n): n is string => !!n));
        setWorkPlaces(sites.map((s) => s.name).filter((n): n is string => !!n));
        setDefaultTaxRate(10);
        if (editId !== null) {
          apply(await estimateApi.get(editId));
        } else if (alive) {
          if (setup?.templateId) {
            apply(await estimateApi.get(setup.templateId), true);
          } else if (setup?.imported) {
            const firstUnitId = u[0]?.id ?? null;
            const keyOf = new Map<number, number>();
            for (const it of setup.imported.items) keyOf.set(it.clientKey, nextKey.current--);
            const mapped: LineRow[] = setup.imported.items.map((it) => ({
              ...emptyRow(
                keyOf.get(it.clientKey)!,
                it.parentClientKey !== null ? (keyOf.get(it.parentClientKey) ?? null) : null,
                it.unitId ?? firstUnitId,
                it.taxRate,
              ),
              name: it.name,
              constructionType: it.constructionType,
              constructionSite: it.constructionSite,
              summary: it.summary,
              memo1: it.memo1,
              amount: it.amount,
              basicUnitPrice: it.basicUnitPrice,
              estimatedUnitPrice: it.estimatedUnitPrice,
              isTaxExempt: it.isTaxExempt,
              taxRate: String(it.taxRate),
            }));
            setRows(mapped);
            setTab("items");
          } else {
            setRows([]);
            if (params.get("template") === "1") {
              setBasic((b) => ({ ...b, issueDate: "", dateOfExpiry: "" }));
            }
          }
          if (setup?.title) setBasic((b) => ({ ...b, title: setup.title ?? "" }));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const depths = useMemo(() => depthMap(rows), [rows]);
  const totals = useMemo(() => calcTotals(rows), [rows]);
  // 子を持つ行はラベル項目 (金額は子の合算)。金額情報を持つのは末端の行だけ
  const labels = useMemo(() => labelKeys(rows), [rows]);
  const rollups = useMemo(() => rollupAmounts(rows), [rows]);
  const overallMarginPct =
    totals.subtotal > 0 ? (((totals.subtotal - totals.cost) / totals.subtotal) * 100).toFixed(1) : "0.0";

  // ---- 未保存の変更の検知 --------------------------------------------------
  // 読込完了時・保存完了時の入力内容 (baseline) と現在の内容を比べる。
  const snapshot = useMemo(() => JSON.stringify({ basic, settings, rows }), [basic, settings, rows]);
  const latestSnapshot = useRef(snapshot);
  latestSnapshot.current = snapshot;
  const baseline = useRef<string | null>(null);
  const rebaseline = useRef(true);
  const [baselineTick, setBaselineTick] = useState(0);
  useEffect(() => {
    if (loading || !rebaseline.current) return;
    rebaseline.current = false;
    baseline.current = snapshot;
  }, [loading, snapshot, baselineTick]);
  /** 次の描画の入力内容を「保存済み」とみなす (状態更新と同じタイミングで呼ぶ) */
  const markSaved = () => {
    rebaseline.current = true;
    setBaselineTick((t) => t + 1);
  };
  const isDirty = () => baseline.current !== null && baseline.current !== latestSnapshot.current;
  const confirmDiscard = () => !isDirty() || window.confirm("保存されていない変更があります。破棄して移動しますか?");

  // ブラウザのタブを閉じる/再読込するときの警告
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!isDirty()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const patchRow = (key: number, patch: Partial<LineRow>, price?: "basic" | "rate" | "estimated") =>
    setRows((rs) =>
      rs.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        return price ? recalcPrice(next, price) : next;
      }),
    );

  const newRow = (parentKey: number | null) =>
    emptyRow(nextKey.current--, parentKey, defaultUnit, defaultTaxRate);

  /** 追加した行の項目名へフォーカスを移す (rows 更新後に反映) */
  const pendingFocusKey = useRef<number | null>(null);
  useEffect(() => {
    const key = pendingFocusKey.current;
    if (key === null) return;
    pendingFocusKey.current = null;
    const idx = rows.findIndex((r) => r.key === key);
    if (idx < 0) return;
    document
      .querySelector<HTMLElement>(`[data-grid-row="${idx}"][data-grid-column="0"]`)
      ?.focus({ preventScroll: false });
  }, [rows]);

  const addRootItem = () => {
    const row = newRow(null);
    pendingFocusKey.current = row.key;
    setRows((rs) => addRoot(rs, row));
  };

  /** 行ホバーの「↑挿入 / ↓挿入」: 対象行と同じ階層に空行を挿入 */
  const insertNear = (refKey: number, position: "before" | "after") => {
    const row = newRow(null);
    pendingFocusKey.current = row.key;
    setRows((rs) => insertSibling(rs, refKey, row, position));
  };

  /** 行ホバーの「子追加」: 対象行の直下 (末尾の子) に子項目を追加 */
  const addChildTo = (parentKey: number) => {
    if ((depths.get(parentKey) ?? 0) >= 4) return;
    const row = newRow(parentKey);
    pendingFocusKey.current = row.key;
    setRows((rs) => addChild(rs, parentKey, row));
  };

  const removeSelected = () => {
    if (selected.size === 0) return;
    let next = rows;
    for (const key of selected) {
      if (next.some((r) => r.key === key)) next = removeBlock(next, key);
    }
    // 子項目も一緒に消えるため、実際に消える件数を確認ダイアログに出す
    const removed = rows.length - next.length;
    const message =
      removed > selected.size
        ? `選択した${selected.size}件を削除しますか?\n子項目を含め、合計${removed}件の明細が削除されます。`
        : `選択した${removed}件の明細を削除しますか?`;
    if (!window.confirm(`${message}\n(「保存」を押すまでは確定しません)`)) return;
    setRows(next);
    setSelected(new Set());
  };

  const toggleSelect = (key: number, checked: boolean) => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (checked) n.add(key);
      else n.delete(key);
      return n;
    });
  };

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2400);
  };

  /** 保存済みの見積は API でコピー、未保存の見積は現在の入力内容でテンプレートを新規登録する */
  const saveAsTemplate = async () => {
    setError(null);
    try {
      if (editId === null) {
        const dto = buildDto();
        if (!dto) return;
        if (!dto.title) {
          setTab("basic");
          setError("テンプレートとして保存するには見積タイトルが必要です");
          return;
        }
        const created = await estimateApi.create({
          ...dto,
          isTemplate: true,
          estimateNumber: null,
          issueDate: null,
          dateOfExpiry: null,
        });
        flashNotice(`テンプレート「${created.title ?? created.id}」として保存しました`);
        return;
      }
      const copied = await estimateApi.copy(editId, { asTemplate: true });
      flashNotice(`テンプレート「${copied.title ?? copied.id}」を作成しました`);
    } catch (e) {
      setError(errMsg(e));
    }
  };

  /** 保存済みの見積を複製 (新しい見積番号で別の見積として作成) して、その編集画面へ移動 */
  const copyEstimate = async () => {
    if (editId === null || !confirmDiscard()) return;
    setError(null);
    try {
      const copied = await estimateApi.copy(editId, { asTemplate: false });
      navigate(`/estimates/${copied.id}`);
    } catch (e) {
      setError(errMsg(e));
    }
  };

  /** 入力検証 + 送信 DTO 生成。不正なら画面にエラーを出して null */
  const buildDto = () => {
    setError(null);
    setNotice(null);
    if (rows.some((r) => r.unitId === null)) {
      setTab("items");
      setError("単位が未選択の明細があります");
      return null;
    }
    return {
      title: nz(basic.title),
      addressName: nz(basic.addressName),
      personInChargeId: basic.personInChargeId,
      constructionStartDate: nz(basic.constructionStartDate),
      constructionEndDate: nz(basic.constructionEndDate),
      estimateNumber: nz(basic.estimateNumber),
      estimateName: nz(basic.estimateName),
      estimateAddress: nz(basic.estimateAddress),
      issueDate: nz(basic.issueDate),
      dateOfExpiry: nz(basic.dateOfExpiry),
      isTemplate: settings.isTemplate,
      remarks: nz(basic.remarks),
      companyAddress: nz(settings.companyAddress),
      companyPostalCode: nz(settings.companyPostalCode),
      companySealUrl: nz(settings.companySealUrl),
      companyLogoUrl: nz(settings.companyLogoUrl),
      companyInvoiceNumber: nz(settings.companyInvoiceNumber),
      contingencyCostRate: settings.contingencyCostRate,
      items: rowsToInput(rows),
    };
  };

  const save = async () => {
    const dto = buildDto();
    if (!dto) return;
    setSaving(true);
    try {
      if (editId === null) {
        const created = await estimateApi.create(dto);
        setSavedFlash(true);
        try {
          await reloadConstructionMasters();
        } catch {
          /* マスタ再読込失敗は保存自体には影響しない */
        }
        navigate(`/estimates/${created.id}`, { replace: true });
      } else {
        apply(await estimateApi.update(editId, dto));
        markSaved();
        setSavedFlash(true);
        window.setTimeout(() => setSavedFlash(false), 2000);
        try {
          await reloadConstructionMasters();
        } catch {
          /* ignore */
        }
      }
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const handleGridKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    const target = event.target as HTMLElement;
    const row = Number(target.dataset.gridRow);
    const column = Number(target.dataset.gridColumn);
    if (!Number.isInteger(row) || !Number.isInteger(column)) return;
    const nextRow = row + (event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0);
    const nextColumn =
      column + (event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0);
    const nextControl = event.currentTarget.querySelector<HTMLElement>(
      `[data-grid-row="${nextRow}"][data-grid-column="${nextColumn}"]`,
    );
    if (nextControl) {
      event.preventDefault();
      nextControl.focus();
    }
  };

  const moveItem = (targetKey: number, position: "before" | "after") => {
    if (draggedKey === null) return;
    setRows((rs) => moveBlockRelative(rs, draggedKey, targetKey, position));
    setDraggedKey(null);
    setDragTarget(null);
  };

  const setB = <K extends keyof Basic>(k: K, v: Basic[K]) => setBasic((b) => ({ ...b, [k]: v }));

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: "var(--color-bg)" }}>
        <p className="text-sm" style={{ color: "var(--color-muted)" }}>
          読み込み中...
        </p>
      </div>
    );
  }

  const taxOptions = [...TAX_RATE_OPTIONS];

  return (
    <div
      className={`flex flex-col ${tab === "items" ? "h-screen overflow-hidden" : "min-h-screen"}`}
      style={{ background: "var(--color-bg)" }}
    >
      {/* Header */}
      <header
        style={{
          background: "var(--color-surface)",
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        <div className="flex h-14 w-full items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <BackButton
              label="ホーム"
              onClick={() => {
                if (confirmDiscard()) navigate("/");
              }}
            />
            <div style={{ width: 1, height: 18, background: "var(--color-border)" }} />
            <h1 className="text-sm font-semibold" style={{ color: "var(--color-text)" }}>
              {editId === null ? "新規見積作成" : "見積編集"}
            </h1>
            {basic.estimateNumber && (
              <span
                className="rounded px-2 py-1 text-xs"
                style={{
                  background: "var(--color-bg)",
                  color: "var(--color-muted)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {basic.estimateNumber}
              </span>
            )}
            {settings.isTemplate && (
              <span
                className="rounded px-2 py-0.5 text-xs font-medium"
                style={{ background: "var(--color-accent-light)", color: "var(--color-accent)" }}
              >
                テンプレート
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {notice && (
              <span className="text-xs" style={{ color: "var(--color-accent)" }} role="status">
                {notice}
              </span>
            )}
            {editId !== null && (
              <button
                type="button"
                onClick={() => void saveAsTemplate()}
                className="rounded-lg px-4 py-2 text-sm font-medium"
                style={{
                  border: "1.5px solid var(--color-border)",
                  color: "var(--color-primary)",
                  background: "var(--color-surface)",
                }}
              >
                テンプレートとして保存
              </button>
            )}
            {editId !== null && (
              <button
                type="button"
                disabled={exportingExcel}
                onClick={async () => {
                  if (
                    isDirty() &&
                    !window.confirm("未保存の変更があります。保存済みの内容で Excel を出力しますか？")
                  ) {
                    return;
                  }
                  setError(null);
                  setExportingExcel(true);
                  try {
                    const label = basic.title || basic.estimateName || `estimate_${editId}`;
                    await estimateApi.downloadExcel(editId, `御見積書_${label}.xlsx`);
                    flashNotice("Excel 帳票を出力しました");
                  } catch (e) {
                    setError(errMsg(e));
                  } finally {
                    setExportingExcel(false);
                  }
                }}
                className="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60"
                style={{
                  border: "1.5px solid var(--color-primary)",
                  color: "var(--color-primary)",
                  background: "var(--color-surface)",
                }}
              >
                {exportingExcel ? "出力中..." : "Excel出力"}
              </button>
            )}
            {editId !== null && (
              <button
                type="button"
                disabled={previewingPdf}
                onClick={async () => {
                  if (
                    isDirty() &&
                    !window.confirm("未保存の変更があります。保存済みの内容で PDF をプレビューしますか？")
                  ) {
                    return;
                  }
                  setError(null);
                  setPreviewingPdf(true);
                  try {
                    const blob = await estimateApi.fetchPdfBlob(editId);
                    const url = URL.createObjectURL(blob);
                    const win = window.open(url, "_blank", "noopener");
                    if (!win) {
                      setError("ポップアップがブロックされました。ブラウザの設定で許可してください");
                    }
                    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
                  } catch (e) {
                    setError(errMsg(e));
                  } finally {
                    setPreviewingPdf(false);
                  }
                }}
                className="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60"
                style={{
                  border: "1.5px solid var(--color-border)",
                  color: "var(--color-text)",
                  background: "var(--color-surface)",
                }}
              >
                {previewingPdf ? "生成中..." : "PDFプレビュー"}
              </button>
            )}
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              // 「保存」「保存中...」「保存しました ✓」で幅が変わらないよう最長の文言に合わせた固定幅にする
              className="inline-block w-[9.5rem] rounded-lg py-2 text-center text-sm font-semibold text-white transition-colors disabled:opacity-60"
              style={{
                background: savedFlash ? "var(--color-accent)" : "var(--color-primary)",
              }}
            >
              {saving ? "保存中..." : savedFlash ? "保存しました ✓" : "保存"}
            </button>
            <div className="h-[18px] w-px bg-border" />
            <UserMenu beforeLogout={confirmDiscard} />
          </div>
        </div>
      </header>

      {/* Summary bar */}
      <div style={{ background: "var(--color-primary)" }}>
        <div className="flex w-full flex-wrap items-center gap-8 px-6 py-3">
          {(
            [
              { label: "原価合計", value: formatYen(totals.cost) },
              { label: "見積金額（税抜）", value: formatYen(totals.subtotal) },
              { label: "消費税額", value: formatYen(totals.tax) },
              { label: "見積金額（税込）", value: formatYen(totals.total), highlight: true },
              { label: "粗利率", value: `${overallMarginPct}%`, margin: true },
            ] as const
          ).map((item) => (
            <div key={item.label} className="flex items-center gap-2">
              <span className="text-xs" style={{ color: "rgba(255,255,255,0.8)" }}>
                {item.label}
              </span>
              <span
                className="text-sm font-bold"
                style={{
                  color:
                    "margin" in item && item.margin
                      ? marginTone(parseFloat(overallMarginPct)).colorOnDark
                      : "highlight" in item && item.highlight
                        ? "#FFFFFF"
                        : "rgba(255,255,255,0.9)",
                  fontFamily: "var(--font-mono)",
                }}
                title={
                  "margin" in item && item.margin ? marginTone(parseFloat(overallMarginPct)).label : undefined
                }
              >
                {"margin" in item && item.margin && (
                  <span aria-hidden="true" className="mr-1 text-[0.65rem]">
                    {marginTone(parseFloat(overallMarginPct)).mark}
                  </span>
                )}
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div
        style={{
          background: "var(--color-surface)",
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        <div className="flex w-full gap-0 px-6">
          {(
            [
              ["basic", "基本情報"],
              ["items", "明細"],
              ["settings", "設定"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-current={tab === key ? "page" : undefined}
              className={`px-5 py-3.5 text-sm font-medium transition-colors ${
                tab === key ? "bg-primary text-white" : "text-text-secondary hover:bg-bg hover:text-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="w-full px-6 pt-4">
          <div
            className="rounded-lg px-4 py-3 text-sm"
            style={{ background: "#FDECEA", color: "var(--color-danger)" }}
          >
            {error}
          </div>
        </div>
      )}

      <main
        className={
          tab === "items"
            ? "flex min-h-0 w-full flex-1 flex-col overflow-hidden"
            : "mx-auto w-full max-w-3xl flex-1 px-6 py-8"
        }
      >
        {tab === "basic" && (
          <div>
            <div
              className="rounded-xl p-6"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
              }}
            >
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-sm font-semibold" style={{ color: "var(--color-text)" }}>
                  基本情報
                </h2>
                <div className="flex items-center gap-2">
                  {editId !== null && (
                    <button
                      type="button"
                      onClick={() => void copyEstimate()}
                      className="rounded-lg px-3 py-2 text-xs font-medium"
                      style={{
                        border: "1px solid var(--color-border)",
                        color: "var(--color-primary)",
                        background: "var(--color-surface)",
                      }}
                    >
                      見積をコピー
                    </button>
                  )}
                  {editId === null && (
                    <button
                      type="button"
                      onClick={() => void saveAsTemplate()}
                      className="rounded-lg px-3 py-2 text-xs font-medium"
                      style={{
                        border: "1px solid var(--color-border)",
                        color: "var(--color-text)",
                        background: "var(--color-surface)",
                      }}
                    >
                      テンプレートとして保存
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <InputField
                  label="見積タイトル"
                  value={basic.title}
                  onChange={(v) => setB("title", v)}
                  full
                />
                <InputField
                  label="見積番号"
                  value={basic.estimateNumber}
                  onChange={(v) => setB("estimateNumber", v)}
                  placeholder="空欄で自動採番"
                />
                <InputField
                  label="見積作成日"
                  value={basic.issueDate}
                  onChange={(v) => setB("issueDate", v)}
                  type="date"
                />
                <InputField
                  label="宛先"
                  value={basic.addressName}
                  onChange={(v) => setB("addressName", v)}
                  full
                />
                <InputField
                  label="工事名"
                  value={basic.estimateName}
                  onChange={(v) => setB("estimateName", v)}
                  full
                />
                <div className="col-span-1">
                  <label
                    className="mb-1.5 block text-xs font-medium"
                    style={{ color: "var(--color-text-secondary)" }}
                  >
                    担当者
                  </label>
                  <select
                    value={basic.personInChargeId ?? ""}
                    onChange={(e) =>
                      setB("personInChargeId", e.target.value ? Number(e.target.value) : null)
                    }
                    className="w-full rounded-lg px-3 py-2.5 text-sm outline-none"
                    style={{
                      border: "1.5px solid var(--color-border)",
                      background: "var(--color-surface)",
                      color: "var(--color-text)",
                      fontFamily: "var(--font-jp)",
                    }}
                  >
                    <option value="">(未選択)</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <InputField
                  label="見積有効期限"
                  value={basic.dateOfExpiry}
                  onChange={(v) => setB("dateOfExpiry", v)}
                  type="date"
                />
                <InputField
                  label="工事開始日"
                  value={basic.constructionStartDate}
                  onChange={(v) => setB("constructionStartDate", v)}
                  type="date"
                />
                <InputField
                  label="工事終了日"
                  value={basic.constructionEndDate}
                  onChange={(v) => setB("constructionEndDate", v)}
                  type="date"
                />
                <InputField
                  label="工事場所"
                  value={basic.estimateAddress}
                  onChange={(v) => setB("estimateAddress", v)}
                  full
                />
                <div className="col-span-2">
                  <label
                    className="mb-1.5 block text-xs font-medium"
                    style={{ color: "var(--color-text-secondary)" }}
                  >
                    備考
                  </label>
                  <textarea
                    value={basic.remarks}
                    onChange={(e) => setB("remarks", e.target.value)}
                    rows={3}
                    maxLength={100}
                    placeholder="特記事項や条件などを入力してください"
                    className="w-full resize-none rounded-lg px-3 py-2.5 text-sm outline-none"
                    style={{
                      border: "1.5px solid var(--color-border)",
                      background: "var(--color-surface)",
                      color: "var(--color-text)",
                      fontFamily: "var(--font-jp)",
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "settings" && (
          <div className="space-y-4">
            <div
              className="rounded-xl p-6"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
              }}
            >
              <h2 className="mb-1 text-sm font-semibold" style={{ color: "var(--color-text)" }}>
                デフォルト税率
              </h2>
              <p className="mb-6 text-xs" style={{ color: "var(--color-muted)" }}>
                新規明細の税率を一括指定します。各明細ごとに個別設定もできます。
              </p>
              <div className="flex flex-wrap gap-3">
                {TAX_RATE_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDefaultTaxRate(r)}
                    className="rounded-lg px-5 py-2.5 text-sm font-medium transition-all"
                    style={{
                      background:
                        defaultTaxRate === r ? "var(--color-primary)" : "var(--color-bg)",
                      color: defaultTaxRate === r ? "#fff" : "var(--color-text)",
                      border: `1.5px solid ${
                        defaultTaxRate === r ? "var(--color-primary)" : "var(--color-border)"
                      }`,
                    }}
                  >
                    {taxRateLabel(r)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "items" && (
          <EstimateItemsGrid
            rows={rows}
            onChangeRows={setRows}
            units={units}
            workTypes={workTypes}
            workPlaces={workPlaces}
            taxRates={taxOptions}
            defaultUnitId={defaultUnit}
            defaultTaxRate={defaultTaxRate}
            nextKeyRef={nextKey}
            onOpenImportEstimate={() => setImportOpen(true)}
            onOpenAddDiscount={() => setDiscountOpen(true)}
            onOpenImportExcel={() => setExcelImportOpen(true)}
            focusRowKey={focusRowKey}
            className="min-h-0 flex-1"
          />
        )}
      </main>

      <ImportEstimateModal
        open={importOpen}
        excludeId={editId}
        onClose={() => setImportOpen(false)}
        onImported={(detail) => {
          const imported = rowsFromEstimateAsGroup(detail, () => nextKey.current--, defaultTaxRate, defaultUnit);
          setRows((prev) => [...prev, ...imported]);
          if (imported.length > 0) {
            setFocusRowKey(imported[0].key);
            flashNotice(`「${imported[0].name}」から ${detail.items.length} 件の明細を取り込みました`);
          }
        }}
      />

      <AddDiscountModal
        open={discountOpen}
        baseSubtotal={totals.subtotal}
        onClose={() => setDiscountOpen(false)}
        onAdd={({ name, amount }) => {
          const shikiUnit = units.find((u) => u.name === "式")?.id ?? defaultUnit;
          const key = nextKey.current--;
          const discountRow: LineRow = {
            ...emptyRow(key, null, shikiUnit, 0),
            name,
            amount: "1",
            basicUnitPrice: "0",
            estimatedUnitPrice: String(-amount),
            isTaxExempt: true,
            taxRate: "0",
          };
          setRows((prev) => [...prev, discountRow]);
          setFocusRowKey(key);
          flashNotice(`値引「${name}」（${formatYen(-amount)}）を追加しました`);
        }}
      />

      <ImportExcelModal
        open={excelImportOpen}
        mode="append"
        onClose={() => setExcelImportOpen(false)}
        onConfirmed={(res) => {
          const keyOf = new Map<number, number>();
          for (const it of res.items) keyOf.set(it.clientKey, nextKey.current--);
          const mapped: LineRow[] = res.items.map((it) => ({
            ...emptyRow(
              keyOf.get(it.clientKey)!,
              it.parentClientKey !== null ? (keyOf.get(it.parentClientKey) ?? null) : null,
              it.unitId ?? defaultUnit,
              it.taxRate,
            ),
            name: it.name,
            constructionType: it.constructionType,
            constructionSite: it.constructionSite,
            summary: it.summary,
            memo1: it.memo1,
            amount: it.amount,
            basicUnitPrice: it.basicUnitPrice,
            estimatedUnitPrice: it.estimatedUnitPrice,
            isTaxExempt: it.isTaxExempt,
            taxRate: String(it.taxRate),
          }));
          setRows((prev) => [...prev, ...mapped]);
          if (mapped.length > 0) {
            setFocusRowKey(mapped[0].key);
            flashNotice(`Excel から ${mapped.length} 件の明細を取り込みました`);
          }
        }}
      />
    </div>
  );
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  half,
  full,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  half?: boolean;
  full?: boolean;
  placeholder?: string;
}) {
  return (
    <div className={full ? "col-span-2" : half ? "col-span-1" : "col-span-1"}>
      <label
        className="mb-1.5 block text-xs font-medium"
        style={{ color: "var(--color-text-secondary)" }}
      >
        {label}
      </label>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg px-3 py-2.5 text-sm outline-none transition-all"
        style={{
          border: "1.5px solid var(--color-border)",
          background: "var(--color-surface)",
          color: "var(--color-text)",
          fontFamily: "var(--font-jp)",
        }}
      />
    </div>
  );
}

function ItemRow({
  row,
  depth,
  isLabel,
  rolled,
  rowIndex,
  isLast,
  selected,
  units,
  workTypes,
  workPlaces,
  taxRates,
  isDragging,
  dropPosition,
  onSelect,
  onInsertBefore,
  onInsertAfter,
  onAddChild,
  onChange,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  row: LineRow;
  depth: number;
  /** 子を持つ行。数量・単価を持たず、金額は子の合算 */
  isLabel: boolean;
  /** ラベル項目の合算 (末端は自身の値と同じ) */
  rolled: { cost: number; amount: number };
  rowIndex: number;
  isLast: boolean;
  selected: boolean;
  units: UnitDto[];
  workTypes: string[];
  workPlaces: string[];
  taxRates: number[];
  isDragging: boolean;
  dropPosition: "before" | "after" | null;
  onSelect: (checked: boolean) => void;
  onInsertBefore: () => void;
  onInsertAfter: () => void;
  onAddChild: () => void;
  onChange: (patch: Partial<LineRow>, price?: "basic" | "rate" | "estimated") => void;
  onDragStart: () => void;
  onDragOver: (position: "before" | "after") => void;
  onDrop: (position: "before" | "after") => void;
  onDragEnd: () => void;
}) {
  // ラベル項目は子の合算、末端は自身の数量×単価
  const cost = isLabel ? rolled.cost : lineCost(row);
  const est = isLabel ? rolled.amount : lineAmount(row);
  const margin =
    est > 0 ? Math.round(((est - cost) / est) * 1000) / 10 : 0;

  /** ラベル項目で入力を持たないセルの表示 */
  const labelBlank = (
    <span
      className="block text-center text-xs"
      style={{ color: "var(--color-muted)" }}
      title="子項目を持つため、金額は子項目の合算で表示されます"
    >
      -
    </span>
  );

  const cellStyle: CSSProperties = {
    borderBottom: isLast ? "none" : "1px solid var(--color-border)",
    background: selected
      ? "var(--color-accent-light)"
      : depth > 0
        ? "var(--color-bg)"
        : "transparent",
  };

  return (
    <tr
      className="group"
      style={{
        opacity: isDragging ? 0.45 : 1,
        borderTop: dropPosition === "before" ? "2px solid var(--color-accent)" : undefined,
        borderBottom: dropPosition === "after" ? "2px solid var(--color-accent)" : undefined,
      }}
      onDragOver={(event) => {
        event.preventDefault();
        const bounds = event.currentTarget.getBoundingClientRect();
        onDragOver(event.clientY < bounds.top + bounds.height / 2 ? "before" : "after");
      }}
      onDrop={(event) => {
        event.preventDefault();
        const bounds = event.currentTarget.getBoundingClientRect();
        onDrop(event.clientY < bounds.top + bounds.height / 2 ? "before" : "after");
      }}
    >
      {/* 選択セル: ハンドルより右側のセル全面をチェックボックスの当たり判定にする */}
      <td className="relative p-0" style={cellStyle}>
        <span
          draggable
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(row.key));
            onDragStart();
          }}
          onDragEnd={onDragEnd}
          className="absolute inset-y-0 left-0 flex w-6 select-none items-center justify-center cursor-grab active:cursor-grabbing"
          style={{ color: "var(--color-muted)" }}
          title="ドラッグして並べ替え"
        >
          <DragHandleIcon />
        </span>
        <label
          className="absolute inset-y-0 left-6 right-0 flex cursor-pointer items-center justify-center"
          title="選択"
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={(e) => onSelect(e.target.checked)}
            aria-label={`${row.name || "項目"}を選択`}
            className="h-4 w-4"
            style={{ accentColor: "var(--color-primary)" }}
          />
        </label>
      </td>
      <td
        className="px-2 py-2.5"
        style={{
          ...cellStyle,
          paddingLeft: depth > 0 ? 12 + depth * 12 : undefined,
        }}
      >
        <div className="estimate-grid-name-scroll">
          <div className={`estimate-grid-name-inner ${isLabel ? "font-semibold" : ""}`}>
            {depth > 0 && (
              <span className="shrink-0" style={{ color: "var(--color-border-strong)" }}>
                └
              </span>
            )}
            <ItemInput
              value={row.name}
              onChange={(v) => onChange({ name: String(v) })}
              rowIndex={rowIndex}
              columnIndex={0}
              expandToContent
            />
          </div>
        </div>
      </td>
      <td className="overflow-hidden px-2 py-2.5" style={cellStyle}>
        <EditableComboBox
          value={row.constructionType}
          onChange={(v) => onChange({ constructionType: v })}
          options={workTypes}
          rowIndex={rowIndex}
          columnIndex={1}
          label="工事種類"
        />
      </td>
      <td className="overflow-hidden px-2 py-2.5" style={cellStyle}>
        <EditableComboBox
          value={row.constructionSite}
          onChange={(v) => onChange({ constructionSite: v })}
          options={workPlaces}
          rowIndex={rowIndex}
          columnIndex={2}
          label="工事場所"
        />
      </td>
      <td className="px-3 py-2.5" style={cellStyle}>
        <ItemInput
          value={row.summary}
          onChange={(v) => onChange({ summary: String(v) })}
          rowIndex={rowIndex}
          columnIndex={3}
        />
      </td>
      <td className="px-3 py-2.5" style={cellStyle}>
        <ItemInput
          value={row.memo1}
          onChange={(v) => onChange({ memo1: String(v) })}
          multiline
          rowIndex={rowIndex}
          columnIndex={4}
        />
      </td>
      <td className="px-1.5 py-2.5 text-right" style={cellStyle}>
        {isLabel ? (
          labelBlank
        ) : (
          <ItemInput
            value={row.amount}
            onChange={(v) => onChange({ amount: String(v) })}
            numeric
            rowIndex={rowIndex}
            columnIndex={5}
          />
        )}
      </td>
      <td className="overflow-hidden px-1.5 py-2.5" style={cellStyle}>
        {isLabel ? (
          labelBlank
        ) : (
        <select
          value={row.unitId ?? ""}
          onChange={(e) =>
            onChange({ unitId: e.target.value ? Number(e.target.value) : null })
          }
          data-grid-row={rowIndex}
          data-grid-column={6}
          className="estimate-grid-field w-full min-w-0 cursor-pointer bg-transparent text-xs outline-none"
          style={{ color: "var(--color-text)", fontFamily: "var(--font-jp)" }}
        >
          <option value="">--</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        )}
      </td>
      <td className="px-3 py-2.5 text-right" style={cellStyle}>
        {isLabel ? (
          labelBlank
        ) : (
          <ItemInput
            value={row.basicUnitPrice}
            onChange={(v) => onChange({ basicUnitPrice: String(v) }, "basic")}
            numeric
            price
            rowIndex={rowIndex}
            columnIndex={7}
          />
        )}
      </td>
      <td
        className="px-3 py-2.5 text-right"
        style={{
          ...cellStyle,
          fontFamily: "var(--font-mono)",
          color: "var(--color-text-secondary)",
        }}
      >
        {formatYen(cost)}
      </td>
      <td className="px-3 py-2.5 text-right" style={cellStyle}>
        {isLabel ? (
          labelBlank
        ) : (
          <ItemInput
            value={row.estimatedUnitPrice}
            onChange={(v) => onChange({ estimatedUnitPrice: String(v) }, "estimated")}
            numeric
            price
            rowIndex={rowIndex}
            columnIndex={8}
          />
        )}
      </td>
      <td
        className="px-3 py-2.5 text-right font-semibold"
        style={{
          ...cellStyle,
          fontFamily: "var(--font-mono)",
          color: "var(--color-primary)",
        }}
      >
        {formatYen(est)}
      </td>
      <td
        className="px-3 py-2.5 text-right font-semibold"
        style={{
          ...cellStyle,
          fontFamily: "var(--font-mono)",
          color: marginTone(margin).color,
        }}
        title={marginTone(margin).label}
      >
        <span aria-hidden="true" className="mr-1 text-[0.65rem]">
          {marginTone(margin).mark}
        </span>
        {margin.toFixed(1)}%
      </td>
      <td className="px-3 py-2.5 text-center" style={cellStyle}>
        {isLabel ? (
          labelBlank
        ) : (
        <select
          value={row.isTaxExempt ? 0 : Number(row.taxRate) || 0}
          onChange={(e) => {
            const rate = Number(e.target.value);
            onChange({
              taxRate: String(rate),
              isTaxExempt: rate === 0,
            });
          }}
          data-grid-row={rowIndex}
          data-grid-column={9}
          className="estimate-grid-field cursor-pointer bg-transparent text-center text-xs outline-none"
          style={{ color: "var(--color-text)" }}
        >
          {taxRates.map((r) => (
            <option key={r} value={r}>
              {taxRateLabel(r)}
            </option>
          ))}
        </select>
        )}
      </td>
      {/* 行ホバー (またはキーボードフォーカス) で出る挿入ボタン。幅0のアンカーから右端に浮かせる */}
      <td
        className="p-0"
        style={{
          ...cellStyle,
          position: "sticky",
          right: 0,
          width: 0,
          overflow: "visible",
          background: "transparent",
        }}
      >
        <div className="pointer-events-none absolute right-2 top-1/2 z-10 flex -translate-y-1/2 items-center gap-1 rounded-lg border border-border bg-surface/95 px-1.5 py-1 opacity-0 shadow-sm transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
          <RowActionButton
            label="↑挿入"
            title="この行の上に、同じ階層の項目を挿入"
            onClick={onInsertBefore}
          />
          <RowActionButton
            label="↓挿入"
            title={
              depth === 0
                ? "この行(子項目を含む)の下に、最上位の項目を挿入"
                : "この行(子項目を含む)の下に、同じ階層の項目を挿入"
            }
            onClick={onInsertAfter}
          />
          <RowActionButton
            label="子追加"
            title={depth >= 4 ? "階層は最大5階層です" : "この行の直下に子項目を追加"}
            disabled={depth >= 4}
            onClick={onAddChild}
          />
        </div>
      </td>
    </tr>
  );
}

function RowActionButton({
  label,
  title,
  disabled,
  onClick,
}: {
  label: string;
  title: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="whitespace-nowrap rounded border border-border bg-surface px-2 py-1 text-xs font-medium text-text-secondary transition-colors hover:bg-bg disabled:opacity-40"
    >
      {label}
    </button>
  );
}

function ItemInput({
  value,
  onChange,
  numeric = false,
  price = false,
  multiline = false,
  expandToContent = false,
  rowIndex,
  columnIndex,
}: {
  value: string | number;
  onChange: (value: string | number) => void;
  numeric?: boolean;
  price?: boolean;
  multiline?: boolean;
  /** 長い値は実測幅まで広げ、親の overflow-x でセル内スクロールさせる */
  expandToContent?: boolean;
  rowIndex: number;
  columnIndex: number;
}) {
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [contentWidthPx, setContentWidthPx] = useState<number | null>(null);
  const num = typeof value === "number" ? value : toNumOrNull(String(value));
  const displayValue =
    price && !focused && num !== null ? num.toLocaleString("ja-JP") : value;
  const text = String(displayValue ?? "");

  useLayoutEffect(() => {
    if (!expandToContent || !inputRef.current) {
      setContentWidthPx(null);
      return;
    }
    const el = inputRef.current;
    const scroller = el.closest(".estimate-grid-name-scroll") as HTMLElement | null;
    if (!scroller) return;

    const style = getComputedStyle(el);
    const canvas = getMeasureCanvas();
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const textW = Math.ceil(ctx.measureText(text || " ").width) + 8;

    const inner = el.parentElement;
    let siblingsW = 0;
    if (inner) {
      for (const child of Array.from(inner.children)) {
        if (child !== el) siblingsW += (child as HTMLElement).offsetWidth;
      }
      const gap = Number.parseFloat(getComputedStyle(inner).columnGap || getComputedStyle(inner).gap || "0") || 0;
      siblingsW += gap;
    }
    const available = Math.max(0, scroller.clientWidth - siblingsW);
    // 文字が枠より長いときだけ広げ、親スクロールを発火させる
    setContentWidthPx(Math.max(textW, available));
  }, [expandToContent, text, focused]);

  const shared = {
    value: displayValue ?? "",
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (price) {
        const digits = event.target.value.replace(/\D/g, "");
        onChange(digits === "" ? "" : Number.parseInt(digits, 10));
        return;
      }
      onChange(
        numeric
          ? event.target.value === ""
            ? ""
            : Number(event.target.value)
          : event.target.value,
      );
    },
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    "data-grid-row": rowIndex,
    "data-grid-column": columnIndex,
    className: `estimate-grid-field bg-transparent text-xs outline-none ${expandToContent ? "shrink-0" : "w-full"}`,
    style: {
      color: "var(--color-text)",
      fontFamily: numeric ? "var(--font-mono)" : "var(--font-jp)",
      textAlign: (numeric ? "right" : "left") as "right" | "left",
      minWidth: 0,
      width:
        expandToContent && contentWidthPx != null ? `${contentWidthPx}px` : "100%",
    } as CSSProperties,
  };

  if (multiline) {
    return (
      <textarea {...shared} rows={2} className={`${shared.className} w-full resize-none leading-5`} />
    );
  }
  return (
    <input
      {...shared}
      ref={inputRef}
      type={numeric && !price ? "number" : "text"}
      inputMode={price ? "numeric" : undefined}
    />
  );
}

let measureCanvas: HTMLCanvasElement | null = null;
function getMeasureCanvas() {
  if (!measureCanvas) measureCanvas = document.createElement("canvas");
  return measureCanvas;
}

function EditableComboBox({
  value,
  onChange,
  options,
  rowIndex,
  columnIndex,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  rowIndex: number;
  columnIndex: number;
  label: string;
}) {
  return (
    <div className="estimate-grid-combo box-border flex w-full min-w-0 items-center gap-0.5 overflow-hidden">
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        data-grid-row={rowIndex}
        data-grid-column={columnIndex}
        className="min-w-0 flex-1 truncate bg-transparent text-xs outline-none"
        style={{ color: "var(--color-text)", fontFamily: "var(--font-jp)" }}
        aria-label={label}
      />
      {/* ネイティブ select の選択中テキストが潰れて謎文字になるのを避けるため、矢印は自前描画 */}
      <span className="estimate-grid-combo-picker relative inline-flex shrink-0 items-center justify-center">
        <select
          value=""
          onChange={(event) => onChange(event.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label={`${label}の登録項目を表示`}
          title={`${label}の登録項目を表示`}
        >
          <option value="" disabled hidden />
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
          <path
            d="M2.25 3.75L5 6.75L7.75 3.75"
            stroke="var(--color-muted)"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </div>
  );
}

function DragHandleIcon() {
  return (
    <svg width="14" height="18" viewBox="0 0 14 18" fill="none" aria-hidden="true">
      <circle cx="4" cy="4" r="1.2" fill="currentColor" />
      <circle cx="10" cy="4" r="1.2" fill="currentColor" />
      <circle cx="4" cy="9" r="1.2" fill="currentColor" />
      <circle cx="10" cy="9" r="1.2" fill="currentColor" />
      <circle cx="4" cy="14" r="1.2" fill="currentColor" />
      <circle cx="10" cy="14" r="1.2" fill="currentColor" />
    </svg>
  );
}
