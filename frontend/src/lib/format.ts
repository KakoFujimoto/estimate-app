const yen = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 0 });

export const formatYen = (n: number | null | undefined) =>
  n === null || n === undefined ? "-" : `¥${yen.format(n)}`;

export const formatNumber = (n: number | null | undefined) =>
  n === null || n === undefined ? "-" : yen.format(n);

/** fraction (0.3) -> "30.0%" */
export const formatRate = (fraction: number | null | undefined) =>
  fraction === null || fraction === undefined ? "-" : `${(fraction * 100).toFixed(1)}%`;

export const formatDate = (d: string | null | undefined) => (d ? d.slice(0, 10).replace(/-/g, "/") : "-");

export const formatDateTime = (d: string | null | undefined) => {
  if (!d) return "-";
  // The API returns UTC timestamps without an offset.
  const date = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(d) ? d : `${d}Z`);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/** API の UTC 日時 -> ローカル日付 "yyyy-MM-dd" */
export const formatLocalDate = (d: string | null | undefined) => {
  if (!d) return "-";
  const date = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(d) ? d : `${d}Z`);
  if (Number.isNaN(date.getTime())) return "-";
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
};

/** "" -> null */
export const nz = (s: string | null | undefined): string | null => {
  const t = (s ?? "").trim();
  return t === "" ? null : t;
};

export const toNumOrNull = (s: string): number | null => {
  if (s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
