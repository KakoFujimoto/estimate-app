import type { EstimateDetailDto, EstimateLineInputDto } from "../types";
import { nz, toNumOrNull } from "./format";

/** Editable line (one breakdown + one item). Rows are kept as a flat, pre-ordered tree. */
export interface LineRow {
  /** client key: saved lines use their breakdown id, new lines use negative numbers */
  key: number;
  id: number | null;
  parentKey: number | null;
  name: string;
  constructionType: string;
  constructionSite: string;
  summary: string;
  memo1: string;
  memo2: string;
  amount: string;
  unitId: number | null;
  basicUnitPrice: string;
  estimatedUnitPrice: string;
  /** percent (30 = 30%) */
  rate: string;
  isStatutoryWelfareExpenses: boolean;
  isTaxExempt: boolean;
  taxRate: string;
}

export function emptyRow(key: number, parentKey: number | null, unitId: number | null, taxRate: number): LineRow {
  return {
    key,
    id: null,
    parentKey,
    name: "",
    constructionType: "",
    constructionSite: "",
    summary: "",
    memo1: "",
    memo2: "",
    amount: "1",
    unitId,
    basicUnitPrice: "",
    estimatedUnitPrice: "",
    rate: "",
    isStatutoryWelfareExpenses: false,
    isTaxExempt: taxRate === 0,
    taxRate: String(taxRate),
  };
}

const s = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));

export function rowsFromDetail(d: EstimateDetailDto): LineRow[] {
  return d.items.map((l) => ({
    key: l.id,
    id: l.id,
    parentKey: l.parentId,
    name: s(l.name),
    constructionType: s(l.constructionType),
    constructionSite: s(l.constructionSite),
    summary: s(l.summary),
    memo1: s(l.memo1),
    memo2: s(l.memo2),
    amount: s(l.amount),
    unitId: l.unitId || null,
    basicUnitPrice: s(l.basicUnitPrice),
    estimatedUnitPrice: s(l.estimatedUnitPrice),
    rate: l.plannedGrossProfitRate === null ? "" : String(Math.round(l.plannedGrossProfitRate * 1000) / 10),
    isStatutoryWelfareExpenses: l.isStatutoryWelfareExpenses,
    isTaxExempt: l.isTaxExempt,
    taxRate: s(l.taxRate),
  }));
}

/** 既存見積/テンプレートの明細を「新規行」として複製する (id を捨て、key は -1, -2, ...) */
export function rowsFromDetailAsNew(d: EstimateDetailDto): LineRow[] {
  const keyOf = new Map(d.items.map((l, i) => [l.id, -(i + 1)]));
  return rowsFromDetail(d).map((r) => ({
    ...r,
    key: keyOf.get(r.key) ?? r.key,
    id: null,
    parentKey: r.parentKey === null ? null : (keyOf.get(r.parentKey) ?? null),
  }));
}

/**
 * 既存見積を見出し行 (depth 0) + 配下明細として新規複製する。
 * 最大5階層 (depth 0..4) を超える行は depth 4 に収まるよう親をクランプする。
 */
export function rowsFromEstimateAsGroup(
  detail: EstimateDetailDto,
  allocKey: () => number,
  defaultTaxRate: number,
  defaultUnitId: number | null,
): LineRow[] {
  const groupKey = allocKey();
  const groupTitle = (detail.title || detail.estimateName || "無題の見積").trim();
  const groupRow: LineRow = {
    ...emptyRow(groupKey, null, defaultUnitId, defaultTaxRate),
    name: groupTitle,
    summary: detail.estimateNumber ? `見積番号: ${detail.estimateNumber}` : "",
  };

  const sourceRows = rowsFromDetail(detail);
  if (sourceRows.length === 0) return [groupRow];

  const keyOf = new Map<number, number>();
  for (const r of sourceRows) keyOf.set(r.key, allocKey());

  // 元見積内での深さを計算し、見出し行の配下 (+1) に入れたときに depth 4 を超えないよう親を補正する
  const srcDepths = depthMap(sourceRows);
  const srcByKey = new Map(sourceRows.map((r) => [r.key, r]));

  const imported: LineRow[] = sourceRows.map((r) => {
    const newKey = keyOf.get(r.key)!;
    let mappedParentKey: number;
    if (r.parentKey === null || !keyOf.has(r.parentKey)) {
      mappedParentKey = groupKey;
    } else {
      // 見出し行が depth 0 になるため、元の深さ d は d+1 になる。d+1 > 4 なら祖先を辿って depth 3 相当の親にぶら下げる
      let pKey: number | null = r.parentKey;
      while (pKey !== null && (srcDepths.get(pKey) ?? 0) + 1 >= 4) {
        const pRow = srcByKey.get(pKey);
        pKey = pRow ? pRow.parentKey : null;
      }
      mappedParentKey = pKey !== null && keyOf.has(pKey) ? keyOf.get(pKey)! : groupKey;
    }
    return {
      ...r,
      key: newKey,
      id: null,
      unitId: r.unitId ?? defaultUnitId,
      parentKey: mappedParentKey,
    };
  });

  return [groupRow, ...imported];
}

export function rowsToInput(rows: LineRow[]): EstimateLineInputDto[] {
  const labels = labelKeys(rows);
  return rows.map((r, index) => {
    // 子を持つ行 (ラベル項目) は数量・単価を持たない
    const isLabel = labels.has(r.key);
    const rate = isLabel ? null : toNumOrNull(r.rate);
    return {
      id: r.id,
      clientKey: r.key,
      parentClientKey: r.parentKey,
      name: nz(r.name),
      constructionType: nz(r.constructionType),
      constructionSite: nz(r.constructionSite),
      summary: nz(r.summary),
      memo1: nz(r.memo1),
      memo2: nz(r.memo2),
      amount: isLabel ? null : toNumOrNull(r.amount),
      unitId: r.unitId,
      basicUnitPrice: isLabel ? null : toIntOrNull(r.basicUnitPrice),
      estimatedUnitPrice: isLabel ? null : toIntOrNull(r.estimatedUnitPrice),
      plannedGrossProfitRate: rate === null ? null : clamp(Math.round(rate * 10) / 1000, 0, 0.999),
      isStatutoryWelfareExpenses: r.isStatutoryWelfareExpenses,
      isTaxExempt: r.isTaxExempt,
      taxRate: toNumOrNull(r.taxRate) ?? 0,
      sortOrder: index,
    };
  });
}

function toIntOrNull(v: string): number | null {
  const n = toNumOrNull(v);
  return n === null ? null : Math.round(n);
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// ---------------------------------------------------------------- tree ops

export function depthMap(rows: LineRow[]): Map<number, number> {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const depths = new Map<number, number>();
  const depthOf = (r: LineRow): number => {
    const cached = depths.get(r.key);
    if (cached !== undefined) return cached;
    const parent = r.parentKey === null ? undefined : byKey.get(r.parentKey);
    const d = parent ? depthOf(parent) + 1 : 0;
    depths.set(r.key, d);
    return d;
  };
  rows.forEach(depthOf);
  return depths;
}

/** index one past the last descendant of rows[i] */
function blockEnd(rows: LineRow[], i: number): number {
  const depths = depthMap(rows);
  const d = depths.get(rows[i].key)!;
  let j = i + 1;
  while (j < rows.length && depths.get(rows[j].key)! > d) j++;
  return j;
}

export function addRoot(rows: LineRow[], row: LineRow): LineRow[] {
  return [...rows, { ...row, parentKey: null }];
}

export function addChild(rows: LineRow[], parentKey: number, row: LineRow): LineRow[] {
  const i = rows.findIndex((r) => r.key === parentKey);
  if (i < 0) return rows;
  const end = blockEnd(rows, i);
  return [...rows.slice(0, end), { ...row, parentKey }, ...rows.slice(end)];
}

/**
 * refKey の行と同じ階層 (同じ親) に行を挿入する。
 * "after" は refKey の子孫ブロックの後ろ (= 兄弟として次の位置) に入れる。
 */
export function insertSibling(rows: LineRow[], refKey: number, row: LineRow, position: "before" | "after"): LineRow[] {
  const i = rows.findIndex((r) => r.key === refKey);
  if (i < 0) return rows;
  const at = position === "before" ? i : blockEnd(rows, i);
  return [...rows.slice(0, at), { ...row, parentKey: rows[i].parentKey }, ...rows.slice(at)];
}

export function removeBlock(rows: LineRow[], key: number): LineRow[] {
  const i = rows.findIndex((r) => r.key === key);
  if (i < 0) return rows;
  return [...rows.slice(0, i), ...rows.slice(blockEnd(rows, i))];
}

export function indent(rows: LineRow[], key: number): LineRow[] {
  const i = rows.findIndex((r) => r.key === key);
  if (i <= 0) return rows;
  const depths = depthMap(rows);
  const d = depths.get(key)!;
  for (let j = i - 1; j >= 0; j--) {
    const dj = depths.get(rows[j].key)!;
    if (dj < d) return rows;
    if (dj === d) {
      return rows.map((r) => (r.key === key ? { ...r, parentKey: rows[j].key } : r));
    }
  }
  return rows;
}

export function outdent(rows: LineRow[], key: number): LineRow[] {
  const i = rows.findIndex((r) => r.key === key);
  if (i < 0) return rows;
  const row = rows[i];
  if (row.parentKey === null) return rows;
  const end = blockEnd(rows, i);
  const block = rows.slice(i, end);
  block[0] = { ...block[0], parentKey: rows.find((r) => r.key === row.parentKey)?.parentKey ?? null };
  const rest = [...rows.slice(0, i), ...rows.slice(end)];
  const p = rest.findIndex((r) => r.key === row.parentKey);
  const insertAt = blockEnd(rest, p);
  return [...rest.slice(0, insertAt), ...block, ...rest.slice(insertAt)];
}

export function moveUp(rows: LineRow[], key: number): LineRow[] {
  const i = rows.findIndex((r) => r.key === key);
  if (i <= 0) return rows;
  const parentKey = rows[i].parentKey;
  const depths = depthMap(rows);
  const d = depths.get(key)!;
  let j = -1;
  for (let k = i - 1; k >= 0; k--) {
    const dk = depths.get(rows[k].key)!;
    if (dk < d) break;
    if (dk === d && rows[k].parentKey === parentKey) {
      j = k;
      break;
    }
  }
  if (j < 0) return rows;
  const end = blockEnd(rows, i);
  return [...rows.slice(0, j), ...rows.slice(i, end), ...rows.slice(j, i), ...rows.slice(end)];
}

export function moveDown(rows: LineRow[], key: number): LineRow[] {
  const i = rows.findIndex((r) => r.key === key);
  if (i < 0) return rows;
  const end = blockEnd(rows, i);
  if (end >= rows.length || rows[end].parentKey !== rows[i].parentKey) return rows;
  const nextEnd = blockEnd(rows, end);
  return [...rows.slice(0, i), ...rows.slice(end, nextEnd), ...rows.slice(i, end), ...rows.slice(nextEnd)];
}

export function canIndent(rows: LineRow[], key: number): boolean {
  return indent(rows, key) !== rows;
}
export function canMoveUp(rows: LineRow[], key: number): boolean {
  return moveUp(rows, key) !== rows;
}
export function canMoveDown(rows: LineRow[], key: number): boolean {
  return moveDown(rows, key) !== rows;
}

/**
 * Move a row block (row + descendants) before/after another row's block.
 * parentKey is preserved — DnD only reorders, it does not reparent (Figma behavior).
 * "after" inserts after the target's entire subtree so children stay under their parent.
 */
export function moveBlockRelative(
  rows: LineRow[],
  sourceKey: number,
  targetKey: number,
  position: "before" | "after",
): LineRow[] {
  if (sourceKey === targetKey) return rows;
  const si = rows.findIndex((r) => r.key === sourceKey);
  const ti = rows.findIndex((r) => r.key === targetKey);
  if (si < 0 || ti < 0) return rows;
  const send = blockEnd(rows, si);
  if (ti >= si && ti < send) return rows;
  const block = rows.slice(si, send);
  const without = [...rows.slice(0, si), ...rows.slice(send)];
  const newTi = without.findIndex((r) => r.key === targetKey);
  if (newTi < 0) return rows;
  const insertAt = position === "before" ? newTi : blockEnd(without, newTi);
  return [...without.slice(0, insertAt), ...block, ...without.slice(insertAt)];
}

// ------------------------------------------------------------ calculations

const roundYen = (n: number) => Math.round(n);

export const lineAmount = (r: LineRow) => roundYen((toNumOrNull(r.amount) ?? 0) * (toNumOrNull(r.estimatedUnitPrice) ?? 0));
export const lineCost = (r: LineRow) => roundYen((toNumOrNull(r.amount) ?? 0) * (toNumOrNull(r.basicUnitPrice) ?? 0));

export interface Totals {
  cost: number;
  subtotal: number;
  tax: number;
  total: number;
  welfare: number;
  grossProfitRate: number;
}

/**
 * 子を持つ行 = ラベル項目。自身の数量・単価・税率は持たず、金額は子 (末端) の合算で表す。
 * 金額情報を持つのは子を持たない行 (末端) だけ。
 */
export function labelKeys(rows: LineRow[]): Set<number> {
  const keys = new Set<number>();
  for (const r of rows) if (r.parentKey !== null) keys.add(r.parentKey);
  return keys;
}

/** 行ごとの原価・見積金額。末端は自身の値、ラベル項目は配下の末端の合算 */
export function rollupAmounts(rows: LineRow[]): Map<number, { cost: number; amount: number }> {
  const labels = labelKeys(rows);
  const acc = new Map<number, { cost: number; amount: number }>();
  const result = new Map<number, { cost: number; amount: number }>();
  // フラット配列は親→子の順なので、末尾から処理すると子が必ず先に確定する
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    const own = labels.has(r.key)
      ? (acc.get(r.key) ?? { cost: 0, amount: 0 })
      : { cost: lineCost(r), amount: lineAmount(r) };
    result.set(r.key, own);
    if (r.parentKey !== null) {
      const p = acc.get(r.parentKey) ?? { cost: 0, amount: 0 };
      acc.set(r.parentKey, { cost: p.cost + own.cost, amount: p.amount + own.amount });
    }
  }
  return result;
}

export function calcTotals(rows: LineRow[]): Totals {
  let cost = 0;
  let subtotal = 0;
  let welfare = 0;
  let positiveTotal = 0;
  let discountTotal = 0;
  const taxable = new Map<number, number>();
  const labels = labelKeys(rows);
  for (const r of rows) {
    if (labels.has(r.key)) continue; // ラベル項目は子の合算なので二重計上しない
    const a = lineAmount(r);
    cost += lineCost(r);
    subtotal += a;
    if (r.isStatutoryWelfareExpenses) welfare += a;
    if (a < 0) {
      // マイナス値引行は行ごとの税率を使わず、正の小計の構成比で自動按分する
      discountTotal += a;
    } else {
      positiveTotal += a;
      if (!r.isTaxExempt) {
        const rate = toNumOrNull(r.taxRate) ?? 0;
        taxable.set(rate, (taxable.get(rate) ?? 0) + a);
      }
    }
  }
  let tax = 0;
  taxable.forEach((sum, rate) => {
    const allocatedDiscount =
      discountTotal < 0 && positiveTotal > 0 ? discountTotal * (sum / positiveTotal) : 0;
    const adjusted = Math.max(0, sum + allocatedDiscount);
    tax += Math.floor((adjusted * rate) / 100);
  });
  return {
    cost,
    subtotal,
    tax,
    total: subtotal + tax,
    welfare,
    grossProfitRate: subtotal === 0 ? 0 : Math.round(((subtotal - cost) / subtotal) * 1000) / 1000,
  };
}

/** estimated amount per root line including all descendants (科目内訳) */
export function rootSummary(rows: LineRow[]): { key: number; name: string; amount: number }[] {
  const rollup = rollupAmounts(rows);
  return rows
    .filter((r) => r.parentKey === null)
    .map((r) => ({ key: r.key, name: r.name, amount: rollup.get(r.key)?.amount ?? 0 }));
}

/** Keep unit price / gross profit rate consistent after an edit. */
export function recalcPrice(row: LineRow, changed: "basic" | "rate" | "estimated"): LineRow {
  const basic = toNumOrNull(row.basicUnitPrice);
  const rate = toNumOrNull(row.rate);
  const est = toNumOrNull(row.estimatedUnitPrice);
  if (changed === "estimated") {
    if (basic !== null && est !== null && est > 0) {
      const r = Math.round(((est - basic) / est) * 1000) / 10;
      return { ...row, rate: String(r) };
    }
    return row;
  }
  if (basic !== null && rate !== null && rate < 100) {
    return { ...row, estimatedUnitPrice: String(roundYen(basic / (1 - rate / 100))) };
  }
  return row;
}
