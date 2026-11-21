/** 日本の消費税率の固定選択肢 (マスタ化しない)。0 = 非課税。 */
export const TAX_RATE_OPTIONS = [10, 8, 0] as const;

export const taxRateLabel = (rate: number) => (rate === 0 ? "非課税" : `${rate}%`);
