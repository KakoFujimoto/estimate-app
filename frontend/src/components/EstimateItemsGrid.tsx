import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type MutableRefObject,
} from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  addChild,
  addRoot,
  calcTotals,
  depthMap,
  emptyRow,
  indent,
  insertSibling,
  labelKeys,
  lineAmount,
  lineCost,
  moveBlockRelative,
  moveDown,
  moveUp,
  outdent,
  recalcPrice,
  removeBlock,
  rollupAmounts,
  type LineRow,
} from "../lib/estimateTree";
import { formatYen, marginTone } from "../lib/format";
import { taxRateLabel } from "../lib/taxRates";
import type { UnitDto } from "../types";

type ColId =
  | "rowNum"
  | "name"
  | "constructionType"
  | "constructionSite"
  | "summary"
  | "memo1"
  | "amount"
  | "unitId"
  | "basicUnitPrice"
  | "cost"
  | "estimatedUnitPrice"
  | "estimatedAmount"
  | "margin"
  | "taxRate";

const NAV_COLS: ColId[] = [
  "name",
  "constructionType",
  "constructionSite",
  "summary",
  "memo1",
  "amount",
  "unitId",
  "basicUnitPrice",
  "cost",
  "estimatedUnitPrice",
  "estimatedAmount",
  "margin",
  "taxRate",
];

const COL_LABELS: Record<ColId, string> = {
  rowNum: "#",
  name: "項目名",
  constructionType: "工事種類",
  constructionSite: "工事場所",
  summary: "摘要",
  memo1: "備考",
  amount: "数量",
  unitId: "単位",
  basicUnitPrice: "原単価",
  cost: "原価",
  estimatedUnitPrice: "見積単価",
  estimatedAmount: "見積価格",
  margin: "粗利率",
  taxRate: "税率",
};

const READONLY_COLS = new Set<ColId>(["rowNum", "cost", "estimatedAmount", "margin"]);
const LEAF_ONLY_COLS = new Set<ColId>([
  "amount",
  "unitId",
  "basicUnitPrice",
  "estimatedUnitPrice",
  "taxRate",
]);
const NUMERIC_COLS = new Set<ColId>(["amount", "basicUnitPrice", "estimatedUnitPrice"]);

function isCellEditable(col: ColId, isLabel: boolean): boolean {
  if (READONLY_COLS.has(col)) return false;
  if (isLabel && LEAF_ONLY_COLS.has(col)) return false;
  return true;
}

function getRawCellValue(row: LineRow, col: ColId): string {
  switch (col) {
    case "name":
      return row.name;
    case "constructionType":
      return row.constructionType;
    case "constructionSite":
      return row.constructionSite;
    case "summary":
      return row.summary;
    case "memo1":
      return row.memo1;
    case "amount":
      return row.amount;
    case "unitId":
      return row.unitId ? String(row.unitId) : "";
    case "basicUnitPrice":
      return row.basicUnitPrice;
    case "estimatedUnitPrice":
      return row.estimatedUnitPrice;
    case "taxRate":
      return row.isTaxExempt ? "0" : String(Number(row.taxRate) || 0);
    default:
      return "";
  }
}

interface ActiveCell {
  key: number;
  col: ColId;
}

interface EditingCell {
  key: number;
  col: ColId;
  draft: string;
}

interface ContextMenuState {
  x: number;
  y: number;
  rowKey: number;
}

const columnHelper = createColumnHelper<LineRow>();

export interface EstimateItemsGridProps {
  rows: LineRow[];
  onChangeRows: (updater: (prev: LineRow[]) => LineRow[]) => void;
  units: UnitDto[];
  workTypes: string[];
  workPlaces: string[];
  taxRates: number[];
  defaultUnitId: number | null;
  defaultTaxRate: number;
  nextKeyRef: MutableRefObject<number>;
  /** ツールバーの「+ 見積追加」クリック時のハンドラ (未指定時はボタン非表示) */
  onOpenImportEstimate?: () => void;
  /** ツールバーの「+ 値引追加」クリック時のハンドラ (未指定時はボタン非表示) */
  onOpenAddDiscount?: () => void;
  /** ツールバーの「Excel取込」クリック時のハンドラ (未指定時はボタン非表示) */
  onOpenImportExcel?: () => void;
  /** 外部から追加された行へフォーカス・スクロールするための行キー */
  focusRowKey?: number | null;
  /** 親コンテナ内での高さクラス (例: "flex-1" や "h-[calc(100vh-11.5rem)]") */
  className?: string;
}

export function EstimateItemsGrid({
  rows,
  onChangeRows,
  units,
  workTypes,
  workPlaces,
  taxRates,
  defaultUnitId,
  defaultTaxRate,
  nextKeyRef,
  onOpenImportEstimate,
  onOpenAddDiscount,
  onOpenImportExcel,
  focusRowKey,
  className = "flex-1",
}: EstimateItemsGridProps) {
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [cutKey, setCutKey] = useState<number | null>(null);
  const [dragKey, setDragKey] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    key: number;
    position: "before" | "after";
  } | null>(null);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);

  const gridRef = useRef<HTMLDivElement>(null);
  const inlineInputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  const depths = useMemo(() => depthMap(rows), [rows]);
  const labels = useMemo(() => labelKeys(rows), [rows]);
  const rollups = useMemo(() => rollupAmounts(rows), [rows]);
  const totals = useMemo(() => calcTotals(rows), [rows]);
  const overallMarginPct =
    totals.subtotal > 0
      ? (((totals.subtotal - totals.cost) / totals.subtotal) * 100).toFixed(1)
      : "0.0";

  const visibleRows = useMemo(() => {
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const isHidden = (r: LineRow): boolean => {
      let p = r.parentKey;
      while (p !== null) {
        if (collapsed.has(p)) return true;
        p = byKey.get(p)?.parentKey ?? null;
      }
      return false;
    };
    return rows.filter((r) => !isHidden(r));
  }, [rows, collapsed]);

  const rowNumberByKey = useMemo(() => {
    const m = new Map<number, number>();
    rows.forEach((r, i) => m.set(r.key, i + 1));
    return m;
  }, [rows]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menu]);

  useEffect(() => {
    if (editing && inlineInputRef.current) {
      inlineInputRef.current.focus();
      // type="number" の input は setSelectionRange() を未サポート (呼ぶと InvalidStateError で画面が落ちる)
      if (
        inlineInputRef.current instanceof HTMLInputElement &&
        inlineInputRef.current.type !== "number"
      ) {
        const len = inlineInputRef.current.value.length;
        inlineInputRef.current.setSelectionRange(len, len);
      }
    }
  }, [editing?.key, editing?.col]);

  const applyCellValue = (key: number, col: ColId, value: string) => {
    onChangeRows((rs) =>
      rs.map((r) => {
        if (r.key !== key) return r;
        let next = r;
        switch (col) {
          case "name":
            next = { ...r, name: value };
            break;
          case "constructionType":
            next = { ...r, constructionType: value };
            break;
          case "constructionSite":
            next = { ...r, constructionSite: value };
            break;
          case "summary":
            next = { ...r, summary: value };
            break;
          case "memo1":
            next = { ...r, memo1: value };
            break;
          case "amount":
            next = { ...r, amount: value };
            break;
          case "unitId":
            next = { ...r, unitId: value ? Number(value) : null };
            break;
          case "basicUnitPrice":
            next = recalcPrice({ ...r, basicUnitPrice: value }, "basic");
            break;
          case "estimatedUnitPrice":
            next = recalcPrice({ ...r, estimatedUnitPrice: value }, "estimated");
            break;
          case "taxRate": {
            const rate = Number(value) || 0;
            next = { ...r, taxRate: String(rate), isTaxExempt: rate === 0 };
            break;
          }
          default:
            break;
        }
        return next;
      }),
    );
  };

  const commitEdit = () => {
    if (!editing) return;
    applyCellValue(editing.key, editing.col, editing.draft);
    setEditing(null);
    gridRef.current?.focus();
  };

  const cancelEdit = () => {
    setEditing(null);
    gridRef.current?.focus();
  };

  const startEdit = (key: number, col: ColId, initialDraft?: string) => {
    const row = rows.find((r) => r.key === key);
    if (!row || !isCellEditable(col, labels.has(key))) return;
    if (col === "taxRate" && (rollups.get(key)?.amount ?? 0) < 0) return;
    setActiveCell({ key, col });
    setEditing({
      key,
      col,
      draft: initialDraft !== undefined ? initialDraft : getRawCellValue(row, col),
    });
  };

  const toggleCollapse = (key: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const setOutlineLevel = (level: number) => {
    if (level >= 5) {
      setCollapsed(new Set());
      return;
    }
    const next = new Set<number>();
    for (const r of rows) {
      if (labels.has(r.key) && (depths.get(r.key) ?? 0) >= level - 1) {
        next.add(r.key);
      }
    }
    setCollapsed(next);
  };

  const makeNewRow = (parentKey: number | null) =>
    emptyRow(nextKeyRef.current--, parentKey, defaultUnitId, defaultTaxRate);

  const handleAddRoot = () => {
    const r = makeNewRow(null);
    onChangeRows((rs) => addRoot(rs, r));
    setActiveCell({ key: r.key, col: "name" });
    setEditing({ key: r.key, col: "name", draft: "" });
  };

  const handleInsertNear = (refKey: number, pos: "before" | "after") => {
    const r = makeNewRow(null);
    onChangeRows((rs) => insertSibling(rs, refKey, r, pos));
    setActiveCell({ key: r.key, col: "name" });
    setEditing({ key: r.key, col: "name", draft: "" });
  };

  const handleAddChild = (parentKey: number) => {
    if ((depths.get(parentKey) ?? 0) >= 4) return;
    const r = makeNewRow(parentKey);
    setCollapsed((prev) => {
      if (!prev.has(parentKey)) return prev;
      const n = new Set(prev);
      n.delete(parentKey);
      return n;
    });
    onChangeRows((rs) => addChild(rs, parentKey, r));
    setActiveCell({ key: r.key, col: "name" });
    setEditing({ key: r.key, col: "name", draft: "" });
  };

  const handleDeleteRow = (rowKey: number) => {
    const target = rows.find((r) => r.key === rowKey);
    if (!target) return;
    const next = removeBlock(rows, rowKey);
    const removedCount = rows.length - next.length;
    const msg =
      removedCount > 1
        ? `「${target.name || "(無題)"}」と配下の子項目（合計 ${removedCount} 行）を削除しますか？`
        : `「${target.name || "(無題)"}」を削除しますか？`;
    if (!window.confirm(`${msg}\n(「保存」を押すまでは確定しません)`)) return;
    onChangeRows(() => next);
    if (activeCell?.key === rowKey) setActiveCell(null);
    if (cutKey === rowKey) setCutKey(null);
  };

  const handlePasteCut = (targetKey: number, pos: "before" | "after" = "after") => {
    if (cutKey === null || cutKey === targetKey) {
      setCutKey(null);
      return;
    }
    onChangeRows((rs) => moveBlockRelative(rs, cutKey, targetKey, pos));
    setActiveCell((prev) => ({ key: cutKey, col: prev?.col ?? "name" }));
    setCutKey(null);
  };

  const moveActive = (dRow: number, dCol: number) => {
    if (visibleRows.length === 0) return;
    const curRowIdx = activeCell
      ? visibleRows.findIndex((r) => r.key === activeCell.key)
      : 0;
    const curColIdx = activeCell ? NAV_COLS.indexOf(activeCell.col) : 0;
    const nextRowIdx = Math.max(0, Math.min(visibleRows.length - 1, (curRowIdx < 0 ? 0 : curRowIdx) + dRow));
    const nextColIdx = Math.max(0, Math.min(NAV_COLS.length - 1, (curColIdx < 0 ? 0 : curColIdx) + dCol));
    const nextRow = visibleRows[nextRowIdx];
    const nextCol = NAV_COLS[nextColIdx];
    setActiveCell({ key: nextRow.key, col: nextCol });
    requestAnimationFrame(() => {
      gridRef.current
        ?.querySelector<HTMLElement>(`[data-cell-key="${nextRow.key}"][data-cell-col="${nextCol}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };

  const handleGridKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (editing) return;
    if (!activeCell) return;

    const { key, col } = activeCell;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x") {
      e.preventDefault();
      setCutKey(key);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v" && cutKey !== null) {
      e.preventDefault();
      handlePasteCut(key, "after");
      return;
    }

    if (e.altKey) {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        onChangeRows((rs) => moveUp(rs, key));
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        onChangeRows((rs) => moveDown(rs, key));
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        if ((depths.get(key) ?? 0) < 4) onChangeRows((rs) => indent(rs, key));
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onChangeRows((rs) => outdent(rs, key));
        return;
      }
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(-1, 0);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveActive(1, 0);
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      moveActive(0, -1);
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      moveActive(0, 1);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      moveActive(0, e.shiftKey ? -1 : 1);
      return;
    }
    if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      startEdit(key, col);
      return;
    }
    if (e.key === "Escape") {
      setCutKey(null);
      return;
    }

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (isCellEditable(col, labels.has(key)) && col !== "unitId" && col !== "taxRate") {
        e.preventDefault();
        startEdit(key, col, e.key);
      }
    }
  };

  const columns = useMemo(
    () => [
      columnHelper.display({ id: "rowNum", header: "#", size: 54, minSize: 44, maxSize: 80 }),
      columnHelper.accessor("name", { id: "name", header: "項目名", size: 320, minSize: 160, maxSize: 700 }),
      columnHelper.accessor("constructionType", { id: "constructionType", header: "工事種類", size: 110, minSize: 80 }),
      columnHelper.accessor("constructionSite", { id: "constructionSite", header: "工事場所", size: 100, minSize: 76 }),
      columnHelper.accessor("summary", { id: "summary", header: "摘要", size: 170, minSize: 100 }),
      columnHelper.accessor("memo1", { id: "memo1", header: "備考", size: 220, minSize: 120 }),
      columnHelper.accessor("amount", { id: "amount", header: "数量", size: 74, minSize: 56 }),
      columnHelper.accessor("unitId", { id: "unitId", header: "単位", size: 68, minSize: 56 }),
      columnHelper.accessor("basicUnitPrice", { id: "basicUnitPrice", header: "原単価", size: 96, minSize: 72 }),
      columnHelper.display({ id: "cost", header: "原価", size: 104, minSize: 80 }),
      columnHelper.accessor("estimatedUnitPrice", { id: "estimatedUnitPrice", header: "見積単価", size: 96, minSize: 72 }),
      columnHelper.display({ id: "estimatedAmount", header: "見積価格", size: 112, minSize: 88 }),
      columnHelper.display({ id: "margin", header: "粗利率", size: 84, minSize: 72 }),
      columnHelper.accessor("taxRate", { id: "taxRate", header: "税率", size: 74, minSize: 60 }),
    ],
    [],
  );

  const table = useReactTable({
    data: visibleRows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    columnResizeMode: "onChange",
  });

  const rowNumWidth = table.getColumn("rowNum")?.getSize() ?? 54;

  const activeRow = activeCell ? rows.find((r) => r.key === activeCell.key) ?? null : null;
  const activeIsLabel = activeRow ? labels.has(activeRow.key) : false;
  const activeEditable = activeCell && activeRow ? isCellEditable(activeCell.col, activeIsLabel) : false;

  const formulaValue = useMemo(() => {
    if (!activeCell || !activeRow) return "";
    if (editing && editing.key === activeCell.key && editing.col === activeCell.col) {
      return editing.draft;
    }
    if (activeCell.col === "cost") return formatYen(rollups.get(activeRow.key)?.cost ?? 0);
    if (activeCell.col === "estimatedAmount") return formatYen(rollups.get(activeRow.key)?.amount ?? 0);
    if (activeCell.col === "margin") {
      const r = rollups.get(activeRow.key) ?? { cost: 0, amount: 0 };
      const m = r.amount > 0 ? Math.round(((r.amount - r.cost) / r.amount) * 1000) / 10 : 0;
      return `${m.toFixed(1)}%`;
    }
    if (activeIsLabel && LEAF_ONLY_COLS.has(activeCell.col)) return "-";
    if (activeCell.col === "unitId") {
      return units.find((u) => u.id === activeRow.unitId)?.name ?? "";
    }
    if (activeCell.col === "taxRate") {
      return taxRateLabel(activeRow.isTaxExempt ? 0 : Number(activeRow.taxRate) || 0);
    }
    return getRawCellValue(activeRow, activeCell.col);
  }, [activeCell, activeRow, activeIsLabel, editing, rollups, units]);

  useEffect(() => {
    if (focusRowKey == null) return;
    setActiveCell({ key: focusRowKey, col: "name" });
    requestAnimationFrame(() => {
      const el = gridRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });
  }, [focusRowKey]);

  const autoScrollOnDrag = (clientY: number) => {
    const el = gridRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const edge = 48;
    if (clientY < rect.top + edge) {
      el.scrollTop -= 14;
    } else if (clientY > rect.bottom - edge) {
      el.scrollTop += 14;
    }
  };

  return (
    <div className={`flex flex-col overflow-hidden bg-white ${className}`}>
      {/* ツールバー */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#d0d7de] bg-[#f8fafc] px-4 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded border border-[#d0d7de] bg-white px-2 py-1">
            <span className="mr-1 text-[#5a6070]">階層レベル:</span>
            {[1, 2, 3, 4, 5].map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setOutlineLevel(lv)}
                title={lv === 5 ? "すべて展開" : `レベル ${lv} まで表示`}
                className="h-5 w-5 rounded border border-[#d0d7de] bg-[#f8fafc] font-mono text-[11px] font-semibold text-[#1a1d24] hover:border-[#0b5cad] hover:bg-[#e8f1fb]"
              >
                {lv}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddRoot}
            className="rounded bg-[#1c3a5e] px-2.5 py-1 font-medium text-white hover:bg-[#142b47]"
          >
            + 項目追加
          </button>

          {onOpenImportEstimate && (
            <button
              type="button"
              onClick={onOpenImportEstimate}
              className="rounded border border-[#1c3a5e] bg-white px-2.5 py-1 font-medium text-[#1c3a5e] hover:bg-[#eef4fa]"
            >
              + 見積追加
            </button>
          )}

          {onOpenAddDiscount && (
            <button
              type="button"
              onClick={onOpenAddDiscount}
              className="rounded border border-[#c0392b] bg-white px-2.5 py-1 font-medium text-[#c0392b] hover:bg-[#fdecea]"
            >
              + 値引追加
            </button>
          )}

          {onOpenImportExcel && (
            <button
              type="button"
              onClick={onOpenImportExcel}
              className="rounded border border-[#d0d7de] bg-white px-2.5 py-1 font-medium text-[#1a1d24] hover:bg-[#eef2f6]"
            >
              Excel取込
            </button>
          )}

          {activeRow && (
            <>
              <button
                type="button"
                onClick={() => handleInsertNear(activeRow.key, "before")}
                className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#1a1d24] hover:bg-[#eef2f6]"
              >
                ↑上に挿入
              </button>
              <button
                type="button"
                onClick={() => handleInsertNear(activeRow.key, "after")}
                className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#1a1d24] hover:bg-[#eef2f6]"
              >
                ↓下に挿入
              </button>
              <button
                type="button"
                disabled={(depths.get(activeRow.key) ?? 0) >= 4}
                onClick={() => handleAddChild(activeRow.key)}
                className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#1a1d24] hover:bg-[#eef2f6] disabled:opacity-40"
              >
                + 子追加
              </button>
              <button
                type="button"
                onClick={() => setCutKey(activeRow.key)}
                className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#1a1d24] hover:bg-[#eef2f6]"
                title="Ctrl+X"
              >
                切り取り
              </button>
              {cutKey !== null && (
                <>
                  <button
                    type="button"
                    onClick={() => handlePasteCut(activeRow.key, "after")}
                    className="rounded border border-[#0b5cad] bg-[#e8f1fb] px-2 py-1 font-medium text-[#0b5cad] hover:bg-[#d8e8fa]"
                    title="Ctrl+V"
                  >
                    ここに挿入
                  </button>
                  <button
                    type="button"
                    onClick={() => setCutKey(null)}
                    className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#5a6070] hover:bg-[#eef2f6]"
                    title="Esc"
                  >
                    切り取り解除
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => handleDeleteRow(activeRow.key)}
                className="rounded border border-[#c0392b] bg-white px-2 py-1 text-[#c0392b] hover:bg-[#fdecea]"
              >
                削除
              </button>
            </>
          )}
        </div>

        <div className="text-[11px] text-[#5a6070]">
          表示 {visibleRows.length} / {rows.length} 行 ｜ 行番号ドラッグ・Ctrl+X/V で移動 ｜ Alt+↑↓←→ で移動/階層 ｜ 列境界ドラッグで幅調整
        </div>
      </div>

      {/* 数式バー */}
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-[#c5cdd6] bg-white px-4 text-xs">
        <div className="flex w-36 shrink-0 items-center justify-center rounded border border-[#d0d7de] bg-[#f8fafc] px-2 py-1 font-mono text-[11px] font-semibold text-[#1c3a5e]">
          {activeCell && activeRow
            ? `行${rowNumberByKey.get(activeRow.key)} : ${COL_LABELS[activeCell.col]}`
            : "セル未選択"}
        </div>
        <span className="font-mono text-xs font-semibold text-[#656b76]">fx</span>
        <input
          type="text"
          value={formulaValue}
          disabled={!activeEditable || activeCell?.col === "unitId" || activeCell?.col === "taxRate"}
          placeholder={
            activeRow
              ? activeEditable
                ? "選択中セルの内容をここで編集できます（長い項目名・備考も全文表示）"
                : "読み取り専用セル"
              : "セルをクリックまたは矢印キーで選択してください"
          }
          onChange={(e) => {
            if (!activeCell || !activeEditable) return;
            applyCellValue(activeCell.key, activeCell.col, e.target.value);
          }}
          className="h-7 flex-1 rounded border border-[#d0d7de] bg-white px-2.5 text-xs text-[#1a1d24] outline-none focus:border-[#0b5cad] disabled:bg-[#f8fafc] disabled:text-[#656b76]"
        />
      </div>

      {/* グリッド本体 */}
      <div className="relative flex-1 overflow-hidden">
        <div
          ref={gridRef}
          tabIndex={0}
          onKeyDown={handleGridKeyDown}
          className="h-full overflow-auto bg-white outline-none"
        >
          <table
            className="border-collapse text-xs"
            style={{ width: table.getTotalSize(), tableLayout: "fixed" }}
          >
            <thead className="sticky top-0 z-30 bg-[#eef2f6]">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const colId = header.column.id as ColId;
                    const isStickyLeft = colId === "rowNum" || colId === "name";
                    const leftOffset = colId === "name" ? rowNumWidth : 0;
                    const isRightAlign = [
                      "amount",
                      "basicUnitPrice",
                      "cost",
                      "estimatedUnitPrice",
                      "estimatedAmount",
                      "margin",
                    ].includes(colId);

                    return (
                      <th
                        key={header.id}
                        style={{
                          width: header.getSize(),
                          position: isStickyLeft ? "sticky" : undefined,
                          left: isStickyLeft ? leftOffset : undefined,
                          zIndex: isStickyLeft ? 40 : 30,
                        }}
                        className={`relative select-none border-b border-r border-[#c5cdd6] bg-[#eef2f6] px-2 py-2 font-semibold text-[#374151] ${
                          colId === "rowNum" || colId === "taxRate"
                            ? "text-center"
                            : isRightAlign
                              ? "text-right"
                              : "text-left"
                        } ${colId === "name" ? "shadow-[2px_0_4px_-2px_rgba(0,0,0,0.18)]" : ""}`}
                      >
                        <div className="truncate">
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </div>
                        <div
                          onMouseDown={header.getResizeHandler()}
                          onTouchStart={header.getResizeHandler()}
                          title="ドラッグして列幅を変更"
                          className={`absolute right-0 top-0 h-full w-1.5 cursor-col-resize select-none touch-none hover:bg-[#0b5cad] ${
                            header.column.getIsResizing() ? "bg-[#0b5cad]" : ""
                          }`}
                        />
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>

            <tbody>
              {table.getRowModel().rows.length === 0 && (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="px-6 py-14 text-center text-sm text-[#656b76]"
                  >
                    明細がありません。「+ 項目追加」から作成してください。
                  </td>
                </tr>
              )}
              {table.getRowModel().rows.map((tr) => {
                const row = tr.original;
                const depth = depths.get(row.key) ?? 0;
                const isLabel = labels.has(row.key);
                const isCollapsed = collapsed.has(row.key);
                const isCut = cutKey === row.key;
                const isDropBefore = dropTarget?.key === row.key && dropTarget.position === "before";
                const isDropAfter = dropTarget?.key === row.key && dropTarget.position === "after";
                const rolled = rollups.get(row.key) ?? { cost: 0, amount: 0 };
                const cost = isLabel ? rolled.cost : lineCost(row);
                const est = isLabel ? rolled.amount : lineAmount(row);
                const margin = est > 0 ? Math.round(((est - cost) / est) * 1000) / 10 : 0;

                const rowBg =
                  depth === 0
                    ? isLabel
                      ? "bg-[#f0f4f8]"
                      : "bg-white"
                    : depth === 1
                      ? "bg-[#f8fafc]"
                      : "bg-white";

                return (
                  <tr
                    key={row.key}
                    onContextMenu={(e: ReactMouseEvent) => {
                      e.preventDefault();
                      setActiveCell((prev) => ({ key: row.key, col: prev?.col ?? "name" }));
                      setMenu({ x: e.clientX, y: e.clientY, rowKey: row.key });
                    }}
                    onDragOver={(e) => {
                      if (dragKey === null) return;
                      e.preventDefault();
                      autoScrollOnDrag(e.clientY);
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pos = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                      setDropTarget({ key: row.key, position: pos });
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragKey !== null && dropTarget) {
                        onChangeRows((rs) => moveBlockRelative(rs, dragKey, dropTarget.key, dropTarget.position));
                      }
                      setDragKey(null);
                      setDropTarget(null);
                    }}
                    style={{
                      opacity: dragKey === row.key ? 0.4 : 1,
                      outline: isCut ? "2px dashed #0b5cad" : undefined,
                      outlineOffset: isCut ? "-2px" : undefined,
                    }}
                    className={`${rowBg} hover:bg-[#f2f7fd]`}
                  >
                    {tr.getVisibleCells().map((cell) => {
                      const colId = cell.column.id as ColId;
                      const isStickyLeft = colId === "rowNum" || colId === "name";
                      const leftOffset = colId === "name" ? rowNumWidth : 0;
                      const isActive = activeCell?.key === row.key && activeCell?.col === colId;
                      const isEditing = editing?.key === row.key && editing?.col === colId;

                      const dropBorderClass = isDropBefore
                        ? "border-t-2 border-t-[#0b5cad]"
                        : isDropAfter
                          ? "border-b-2 border-b-[#0b5cad]"
                          : "";

                      const stickyBg =
                        colId === "rowNum"
                          ? activeCell?.key === row.key
                            ? "bg-[#dbeafe]"
                            : "bg-[#f3f5f8]"
                          : depth === 0 && isLabel
                            ? "bg-[#f0f4f8]"
                            : depth === 1
                              ? "bg-[#f8fafc]"
                              : "bg-white";

                      if (colId === "rowNum") {
                        return (
                          <td
                            key={cell.id}
                            draggable
                            onDragStart={(e) => {
                              setDragKey(row.key);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", String(row.key));
                            }}
                            onDragEnd={() => {
                              setDragKey(null);
                              setDropTarget(null);
                            }}
                            onClick={() => {
                              if (editing) commitEdit();
                              setActiveCell({ key: row.key, col: "name" });
                            }}
                            title="ドラッグして行ブロックを移動 / 右クリックでメニュー"
                            style={{
                              width: cell.column.getSize(),
                              position: "sticky",
                              left: 0,
                              zIndex: 20,
                            }}
                            className={`cursor-grab select-none border-b border-r border-[#d0d7de] px-1 py-1.5 text-center font-mono text-[11px] text-[#5a6070] active:cursor-grabbing ${stickyBg} ${dropBorderClass}`}
                          >
                            {rowNumberByKey.get(row.key)}
                          </td>
                        );
                      }

                      const renderContent = () => {
                        if (isEditing) {
                          if (colId === "unitId") {
                            return (
                              <select
                                ref={(el) => {
                                  inlineInputRef.current = el;
                                }}
                                value={editing.draft}
                                onChange={(e) => {
                                  applyCellValue(row.key, colId, e.target.value);
                                  setEditing(null);
                                  gridRef.current?.focus();
                                }}
                                onBlur={() => setEditing(null)}
                                className="h-full w-full bg-white px-1 text-xs outline-none"
                              >
                                <option value="">--</option>
                                {units.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.name}
                                  </option>
                                ))}
                              </select>
                            );
                          }
                          if (colId === "taxRate") {
                            return (
                              <select
                                ref={(el) => {
                                  inlineInputRef.current = el;
                                }}
                                value={editing.draft}
                                onChange={(e) => {
                                  applyCellValue(row.key, colId, e.target.value);
                                  setEditing(null);
                                  gridRef.current?.focus();
                                }}
                                onBlur={() => setEditing(null)}
                                className="h-full w-full bg-white px-1 text-xs outline-none"
                              >
                                {taxRates.map((r) => (
                                  <option key={r} value={r}>
                                    {taxRateLabel(r)}
                                  </option>
                                ))}
                              </select>
                            );
                          }
                          const listId =
                            colId === "constructionType"
                              ? "grid-work-types"
                              : colId === "constructionSite"
                                ? "grid-work-places"
                                : undefined;
                          return (
                            <input
                              ref={(el) => {
                                inlineInputRef.current = el;
                              }}
                              type={NUMERIC_COLS.has(colId) ? "number" : "text"}
                              list={listId}
                              value={editing.draft}
                              onChange={(e) =>
                                setEditing((prev) => (prev ? { ...prev, draft: e.target.value } : null))
                              }
                              onBlur={commitEdit}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  commitEdit();
                                  moveActive(1, 0);
                                } else if (e.key === "Tab") {
                                  e.preventDefault();
                                  commitEdit();
                                  moveActive(0, e.shiftKey ? -1 : 1);
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  cancelEdit();
                                }
                              }}
                              className={`h-full w-full bg-white px-1.5 text-xs outline-none ${
                                NUMERIC_COLS.has(colId) ? "text-right font-mono" : ""
                              }`}
                            />
                          );
                        }

                        if (colId === "name") {
                          return (
                            <div
                              className="flex items-center gap-1 overflow-hidden"
                              style={{ paddingLeft: depth * 16 }}
                            >
                              {isLabel ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleCollapse(row.key);
                                  }}
                                  title={isCollapsed ? "展開する" : "折りたたむ"}
                                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[#b0b8c4] bg-white font-mono text-[10px] font-bold text-[#1c3a5e] hover:border-[#0b5cad] hover:bg-[#e8f1fb]"
                                >
                                  {isCollapsed ? "+" : "−"}
                                </button>
                              ) : (
                                <span className="inline-block w-4 shrink-0 text-center text-[#b0b8c4]">
                                  {depth > 0 ? "└" : ""}
                                </span>
                              )}
                              <span
                                className={`truncate ${isLabel ? "font-semibold text-[#142b47]" : "text-[#1a1d24]"}`}
                                title={row.name}
                              >
                                {row.name || <span className="text-[#9ca3af]">(未入力)</span>}
                              </span>
                            </div>
                          );
                        }

                        if (isLabel && LEAF_ONLY_COLS.has(colId)) {
                          return <span className="block text-center text-[#9ca3af]">-</span>;
                        }
                        if (colId === "cost") {
                          return <span className="font-mono text-[#4b5563]">{formatYen(cost)}</span>;
                        }
                        if (colId === "estimatedAmount") {
                          return (
                            <span
                              className={`font-mono ${
                                est < 0
                                  ? "font-semibold text-[#c0392b]"
                                  : isLabel
                                    ? "font-bold text-[#142b47]"
                                    : "font-semibold text-[#1c3a5e]"
                              }`}
                            >
                              {formatYen(est)}
                            </span>
                          );
                        }
                        if (colId === "margin") {
                          if (est <= 0) {
                            return <span className="block text-center text-[#9ca3af]">-</span>;
                          }
                          const tone = marginTone(margin);
                          return (
                            <span
                              className="font-mono font-semibold"
                              style={{ color: tone.color }}
                              title={tone.label}
                            >
                              <span aria-hidden="true" className="mr-0.5 text-[10px]">
                                {tone.mark}
                              </span>
                              {margin.toFixed(1)}%
                            </span>
                          );
                        }
                        if (colId === "unitId") {
                          return units.find((u) => u.id === row.unitId)?.name ?? "";
                        }
                        if (colId === "taxRate") {
                          if (est < 0) {
                            return <span className="block text-center text-[#9ca3af]">-</span>;
                          }
                          return taxRateLabel(row.isTaxExempt ? 0 : Number(row.taxRate) || 0);
                        }
                        if (colId === "basicUnitPrice" || colId === "estimatedUnitPrice") {
                          const v = getRawCellValue(row, colId);
                          const n = v ? Number(v) : 0;
                          return (
                            <span className={`font-mono ${n < 0 ? "text-[#c0392b]" : ""}`}>
                              {v ? n.toLocaleString("ja-JP") : ""}
                            </span>
                          );
                        }
                        if (colId === "amount") {
                          return <span className="font-mono">{row.amount}</span>;
                        }
                        const text = getRawCellValue(row, colId);
                        return (
                          <span className="block truncate" title={text}>
                            {text}
                          </span>
                        );
                      };

                      const isRightAlign = [
                        "amount",
                        "basicUnitPrice",
                        "cost",
                        "estimatedUnitPrice",
                        "estimatedAmount",
                        "margin",
                      ].includes(colId);

                      return (
                        <td
                          key={cell.id}
                          data-cell-key={row.key}
                          data-cell-col={colId}
                          onClick={() => {
                            if (editing && (editing.key !== row.key || editing.col !== colId)) {
                              commitEdit();
                            }
                            setActiveCell({ key: row.key, col: colId });
                          }}
                          onDoubleClick={() => startEdit(row.key, colId)}
                          style={{
                            width: cell.column.getSize(),
                            position: isStickyLeft ? "sticky" : undefined,
                            left: isStickyLeft ? leftOffset : undefined,
                            zIndex: isStickyLeft ? 20 : undefined,
                          }}
                          className={`h-8 border-b border-r border-[#dde2e8] ${
                            isEditing ? "p-0" : "px-2 py-1"
                          } ${isRightAlign ? "text-right" : colId === "taxRate" ? "text-center" : "text-left"} ${
                            isStickyLeft ? `${stickyBg} shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]` : ""
                          } ${
                            isActive
                              ? "z-25 outline-2 -outline-offset-2 outline-[#0b5cad]"
                              : ""
                          } ${dropBorderClass}`}
                        >
                          {renderContent()}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>

            <tfoot className="sticky bottom-0 z-30 bg-[#eef2f6] shadow-[0_-1px_0_#c5cdd6]">
              <tr>
                <td
                  colSpan={9}
                  style={{ position: "sticky", left: 0, zIndex: 40 }}
                  className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6] px-3 py-2 text-right font-semibold text-[#374151]"
                >
                  合計（末端明細の集計）
                </td>
                <td className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6] px-2 py-2 text-right font-mono font-semibold text-[#1a1d24]">
                  {formatYen(totals.cost)}
                </td>
                <td className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6]" />
                <td className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6] px-2 py-2 text-right font-mono font-bold text-[#0b5cad]">
                  {formatYen(totals.subtotal)}
                </td>
                <td
                  className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6] px-2 py-2 text-right font-mono font-semibold"
                  style={{ color: marginTone(parseFloat(overallMarginPct)).color }}
                >
                  {marginTone(parseFloat(overallMarginPct)).mark} {overallMarginPct}%
                </td>
                <td className="border-t-2 border-[#b0b8c4] bg-[#eef2f6]" />
              </tr>
            </tfoot>
          </table>
        </div>

        {/* グリッド右側の先頭/末尾ジャンプボタン */}
        <div className="pointer-events-none absolute right-5 top-3 z-40 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => gridRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
            className="pointer-events-auto rounded-md border border-[#c5cdd6] bg-white/95 px-2.5 py-1.5 text-xs font-medium text-[#1c3a5e] shadow-sm hover:border-[#0b5cad] hover:bg-[#e8f1fb]"
            title="明細の先頭へ移動"
          >
            ↑ 先頭へ
          </button>
          <button
            type="button"
            onClick={() =>
              gridRef.current?.scrollTo({ top: gridRef.current.scrollHeight, behavior: "smooth" })
            }
            className="pointer-events-auto rounded-md border border-[#c5cdd6] bg-white/95 px-2.5 py-1.5 text-xs font-medium text-[#1c3a5e] shadow-sm hover:border-[#0b5cad] hover:bg-[#e8f1fb]"
            title="明細の末尾へ移動"
          >
            ↓ 末尾へ
          </button>
        </div>
      </div>

      <datalist id="grid-work-types">
        {workTypes.map((w) => (
          <option key={w} value={w} />
        ))}
      </datalist>
      <datalist id="grid-work-places">
        {workPlaces.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {menu && (
        <div
          style={{ top: menu.y, left: menu.x }}
          className="fixed z-50 w-44 rounded-lg border border-[#c5cdd6] bg-white py-1 text-xs shadow-lg"
        >
          <MenuItem label="↑ この行の上に挿入" onClick={() => handleInsertNear(menu.rowKey, "before")} />
          <MenuItem label="↓ この行の下に挿入" onClick={() => handleInsertNear(menu.rowKey, "after")} />
          <MenuItem
            label="+ 子項目を追加"
            disabled={(depths.get(menu.rowKey) ?? 0) >= 4}
            onClick={() => handleAddChild(menu.rowKey)}
          />
          <div className="my-1 border-t border-[#e5e7eb]" />
          <MenuItem label="切り取り (Ctrl+X)" onClick={() => setCutKey(menu.rowKey)} />
          <MenuItem
            label="ここに挿入 (Ctrl+V)"
            disabled={cutKey === null || cutKey === menu.rowKey}
            onClick={() => handlePasteCut(menu.rowKey, "after")}
          />
          {cutKey !== null && (
            <MenuItem label="切り取り解除 (Esc)" onClick={() => setCutKey(null)} />
          )}
          <div className="my-1 border-t border-[#e5e7eb]" />
          <MenuItem
            label="階層を1段下げる (Alt+→)"
            disabled={(depths.get(menu.rowKey) ?? 0) >= 4}
            onClick={() => onChangeRows((rs) => indent(rs, menu.rowKey))}
          />
          <MenuItem
            label="階層を1段上げる (Alt+←)"
            disabled={(depths.get(menu.rowKey) ?? 0) === 0}
            onClick={() => onChangeRows((rs) => outdent(rs, menu.rowKey))}
          />
          <div className="my-1 border-t border-[#e5e7eb]" />
          <MenuItem label="削除" danger onClick={() => handleDeleteRow(menu.rowKey)} />
        </div>
      )}
    </div>
  );
}

function MenuItem({
  label,
  disabled,
  danger,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`block w-full px-3 py-1.5 text-left hover:bg-[#f2f7fd] disabled:opacity-40 ${
        danger ? "text-[#c0392b]" : "text-[#1a1d24]"
      }`}
    >
      {label}
    </button>
  );
}
