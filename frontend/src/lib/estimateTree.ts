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

export function rowsToInput(rows: LineRow[]): EstimateLineInputDto[] {
  return rows.map((r, index) => {
    const rate = toNumOrNull(r.rate);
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
      amount: toNumOrNull(r.amount),
      unitId: r.unitId,
      basicUnitPrice: toIntOrNull(r.basicUnitPrice),
      estimatedUnitPrice: toIntOrNull(r.estimatedUnitPrice),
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

export function calcTotals(rows: LineRow[]): Totals {
  let cost = 0;
  let subtotal = 0;
  let welfare = 0;
  const taxable = new Map<number, number>();
  for (const r of rows) {
    const a = lineAmount(r);
    cost += lineCost(r);
    subtotal += a;
    if (r.isStatutoryWelfareExpenses) welfare += a;
    if (!r.isTaxExempt) {
      const rate = toNumOrNull(r.taxRate) ?? 0;
      taxable.set(rate, (taxable.get(rate) ?? 0) + a);
    }
  }
  let tax = 0;
  taxable.forEach((sum, rate) => {
    tax += Math.floor((sum * rate) / 100);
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
  const out: { key: number; name: string; amount: number }[] = [];
  let current: { key: number; name: string; amount: number } | null = null;
  for (const r of rows) {
    if (r.parentKey === null) {
      current = { key: r.key, name: r.name, amount: 0 };
      out.push(current);
    }
    if (current) current.amount += lineAmount(r);
  }
  return out;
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
