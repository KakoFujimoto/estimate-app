import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EstimateItemsGrid } from "../components/EstimateItemsGrid";
import { Logo } from "../components/Screen";
import { BackButton, Button, Card, Field, Td, Th } from "../components/ui";
import { calcTotals, type LineRow } from "../lib/estimateTree";
import { formatYen, marginTone } from "../lib/format";
import { TAX_RATE_OPTIONS } from "../lib/taxRates";

type ScreenPreset =
  | "estimate-items"
  | "estimate-basic"
  | "home"
  | "master"
  | "setup";

type ContentAlign = "left" | "center";
type ListWidth = "full" | "max-w-7xl";

const SCREEN_PRESETS: { key: ScreenPreset; label: string }[] = [
  { key: "estimate-items", label: "見積編集（明細）" },
  { key: "estimate-basic", label: "見積編集（基本情報）" },
  { key: "home", label: "ホーム（見積一覧）" },
  { key: "master", label: "マスタ管理" },
  { key: "setup", label: "新規見積セットアップ" },
];

const SAMPLE_UNITS = [
  { id: 1, name: "式", sortOrder: 1 },
  { id: 2, name: "ケ所", sortOrder: 2 },
  { id: 3, name: "m2", sortOrder: 3 },
  { id: 4, name: "台", sortOrder: 4 },
];

const SAMPLE_WORK_TYPES = ["電気工事", "給排水工事", "内装工事", "仮設工事"];
const SAMPLE_WORK_PLACES = ["リビング", "キッチン", "浴室", "全体"];

function createInitialRows(): LineRow[] {
  return [
    {
      key: 1,
      id: 1,
      parentKey: null,
      name: "電気設備改修工事（分電盤・照明・コンセント一式）",
      constructionType: "電気工事",
      constructionSite: "全体",
      summary: "",
      memo1: "",
      memo2: "",
      amount: "",
      unitId: 1,
      basicUnitPrice: "",
      estimatedUnitPrice: "",
      rate: "",
      isStatutoryWelfareExpenses: false,
      isTaxExempt: false,
      taxRate: "10",
    },
    {
      key: 2,
      id: 2,
      parentKey: 1,
      name: "LEDダウンライト器具支給・配線・開口・取付工事一式（調光調色対応・埋込穴φ100）",
      constructionType: "電気工事",
      constructionSite: "リビング",
      summary: "パナソニック相当",
      memo1: "既存開口補修含む",
      memo2: "",
      amount: "12",
      unitId: 4,
      basicUnitPrice: "7800",
      estimatedUnitPrice: "12500",
      rate: "",
      isStatutoryWelfareExpenses: false,
      isTaxExempt: false,
      taxRate: "10",
    },
    {
      key: 3,
      id: 3,
      parentKey: 1,
      name: "IH専用回路増設（200V 30A）VVF2.6-3C 配線およびコンセント取付",
      constructionType: "電気工事",
      constructionSite: "キッチン",
      summary: "分電盤〜キッチン",
      memo1: "",
      memo2: "",
      amount: "1",
      unitId: 2,
      basicUnitPrice: "22000",
      estimatedUnitPrice: "36000",
      rate: "",
      isStatutoryWelfareExpenses: false,
      isTaxExempt: false,
      taxRate: "10",
    },
    {
      key: 4,
      id: 4,
      parentKey: null,
      name: "内装仕上げ・クロス貼替工事",
      constructionType: "内装工事",
      constructionSite: "リビング",
      summary: "サンゲツ SP相当",
      memo1: "下地パテ処理含む",
      memo2: "",
      amount: "145",
      unitId: 3,
      basicUnitPrice: "1150",
      estimatedUnitPrice: "1950",
      rate: "",
      isStatutoryWelfareExpenses: false,
      isTaxExempt: false,
      taxRate: "10",
    },
  ];
}

const SAMPLE_ESTIMATES = [
  {
    id: 1,
    number: "EST-2026-001",
    title: "A様邸 キッチン改修",
    address: "A様",
    pic: "管理者",
    updated: "2026-12-12",
    subtotal: 468750,
    tax: 46875,
    gm: 52.4,
  },
  {
    id: 2,
    number: "EST-2026-002",
    title: "B様邸 外装リフォーム工事",
    address: "B様",
    pic: "管理者",
    updated: "2026-12-10",
    subtotal: 930000,
    tax: 93000,
    gm: 46.8,
  },
  {
    id: 3,
    number: "EST-2026-003",
    title: "C社 本社事務所改修工事",
    address: "サンプル商事株式会社",
    pic: "佐藤 健太",
    updated: "2026-12-08",
    subtotal: 1230000,
    tax: 123000,
    gm: 38.2,
  },
];

export default function LayoutPrototypePage() {
  const navigate = useNavigate();
  const [screen, setScreen] = useState<ScreenPreset>("estimate-items");
  const [align, setAlign] = useState<ContentAlign>("left");
  const [listWidth, setListWidth] = useState<ListWidth>("full");
  const [masterTab, setMasterTab] = useState<"company" | "units">("company");

  const [rows, setRows] = useState<LineRow[]>(() => createInitialRows());
  const nextKey = useRef(-1);
  const totals = useMemo(() => calcTotals(rows), [rows]);
  const overallMarginPct =
    totals.subtotal > 0
      ? (((totals.subtotal - totals.cost) / totals.subtotal) * 100).toFixed(1)
      : "0.0";

  const formWrapClass =
    align === "center"
      ? "mx-auto w-full max-w-3xl px-6 py-8"
      : "w-full max-w-3xl px-6 py-8";

  const listWrapClass =
    listWidth === "full"
      ? "w-full px-6 py-8"
      : align === "center"
        ? "mx-auto w-full max-w-7xl px-6 py-8"
        : "w-full max-w-7xl px-6 py-8";

  const isEstimateScreen = screen === "estimate-items" || screen === "estimate-basic";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg">
      {/* 検証用コントロールバー（本番には含まれない） */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-[#111827] px-6 py-2 text-xs text-white">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-[#0b5cad] px-2 py-0.5 font-semibold">レイアウト試作</span>
          <div className="flex flex-wrap items-center gap-1">
            {SCREEN_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setScreen(p.key)}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  screen === p.key
                    ? "bg-white text-[#111827]"
                    : "bg-white/10 text-white/85 hover:bg-white/20"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="text-white/70">本文揃え:</span>
            {(
              [
                ["left", "左揃え"],
                ["center", "中央揃え"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setAlign(k)}
                className={`rounded px-2 py-0.5 ${
                  align === k ? "bg-[#38bdf8] font-semibold text-[#0f172a]" : "bg-white/10 text-white/80"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-white/70">一覧幅:</span>
            {(
              [
                ["full", "フル幅"],
                ["max-w-7xl", "max-w-7xl"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setListWidth(k)}
                className={`rounded px-2 py-0.5 ${
                  listWidth === k ? "bg-[#38bdf8] font-semibold text-[#0f172a]" : "bg-white/10 text-white/80"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="rounded border border-white/30 px-2.5 py-0.5 text-white/90 hover:bg-white/10"
          >
            本番ホームへ戻る
          </button>
        </div>
      </div>

      {/* 統一フル幅ヘッダ（全画面 w-full px-6 で左右位置が一切ブレない） */}
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="flex h-14 w-full items-center justify-between px-6">
          <div className="flex items-center gap-4">
            {screen === "home" ? (
              <Logo />
            ) : (
              <>
                <BackButton label="ホーム" onClick={() => setScreen("home")} />
                <div className="h-[18px] w-px bg-border" />
                <h1 className="text-sm font-semibold text-text">
                  {isEstimateScreen
                    ? "見積編集"
                    : screen === "master"
                      ? "マスタ管理"
                      : "新規見積作成"}
                </h1>
                {isEstimateScreen && (
                  <span className="rounded bg-bg px-2 py-1 font-mono text-xs text-muted">
                    EST-2026-001
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            {screen === "home" && (
              <>
                <span className="text-sm text-text-secondary">管理者</span>
                <Button small variant="outline">
                  ログアウト
                </Button>
              </>
            )}
            {isEstimateScreen && (
              <>
                <Button small variant="outline">
                  テンプレートとして保存
                </Button>
                <Button small variant="outline">
                  PDFプレビュー
                </Button>
                <Button small className="w-[7.5rem]">
                  保存
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 見積編集時: フル幅金額サマリーバー + フル幅タブ帯 */}
      {isEstimateScreen && (
        <>
          <div className="shrink-0 bg-primary">
            <div className="flex w-full flex-wrap items-center gap-8 px-6 py-2.5">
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
                  <span className="text-xs text-white/80">{item.label}</span>
                  <span
                    className="font-mono text-sm font-bold"
                    style={{
                      color:
                        "margin" in item && item.margin
                          ? marginTone(parseFloat(overallMarginPct)).colorOnDark
                          : "highlight" in item && item.highlight
                            ? "#FFFFFF"
                            : "rgba(255,255,255,0.9)",
                    }}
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

          <div className="shrink-0 border-b border-border bg-surface">
            <div className="flex w-full px-6">
              {(
                [
                  ["estimate-basic", "基本情報"],
                  ["estimate-items", "明細"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setScreen(key)}
                  className={`px-5 py-3 text-sm font-medium transition-colors ${
                    screen === key
                      ? "bg-primary text-white"
                      : "text-text-secondary hover:bg-bg hover:text-text"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* マスタ管理時: フル幅タブ帯 */}
      {screen === "master" && (
        <div className="shrink-0 border-b border-border bg-surface">
          <div className="flex w-full px-6">
            {(
              [
                ["company", "自社情報"],
                ["units", "単位"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMasterTab(key)}
                className={`px-5 py-3 text-sm font-medium transition-colors ${
                  masterTab === key
                    ? "bg-primary text-white"
                    : "text-text-secondary hover:bg-bg hover:text-text"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 本文エリア（用途別3プリセット） */}
      {screen === "estimate-items" ? (
        <main className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
          <EstimateItemsGrid
            rows={rows}
            onChangeRows={setRows}
            units={SAMPLE_UNITS}
            workTypes={SAMPLE_WORK_TYPES}
            workPlaces={SAMPLE_WORK_PLACES}
            taxRates={[...TAX_RATE_OPTIONS]}
            defaultUnitId={1}
            defaultTaxRate={10}
            nextKeyRef={nextKey}
            className="min-h-0 flex-1"
          />
        </main>
      ) : (
        <main className="flex-1 overflow-auto">
          {screen === "estimate-basic" && (
            <div className={formWrapClass}>
              <Card title="基本情報">
                <div className="grid gap-5 md:grid-cols-2">
                  <Field label="見積タイトル" className="md:col-span-2">
                    <input className="ui-input" defaultValue="A様邸 キッチン改修" />
                  </Field>
                  <Field label="宛先">
                    <input className="ui-input" defaultValue="A様" />
                  </Field>
                  <Field label="見積番号">
                    <input className="ui-input" defaultValue="EST-2026-001" />
                  </Field>
                  <Field label="工事名称" className="md:col-span-2">
                    <input className="ui-input" defaultValue="A様邸 キッチン改修工事" />
                  </Field>
                  <Field label="発行日">
                    <input type="date" className="ui-input" defaultValue="2026-12-01" />
                  </Field>
                  <Field label="有効期限">
                    <input type="date" className="ui-input" defaultValue="2026-12-31" />
                  </Field>
                </div>
              </Card>
            </div>
          )}

          {screen === "home" && (
            <div className={listWrapClass}>
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold text-text">ホーム</h1>
                  <p className="mt-0.5 text-sm text-text-secondary">
                    直近の見積を確認・管理できます
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Button variant="outline" onClick={() => setScreen("master")}>
                    マスタ管理
                  </Button>
                  <Button onClick={() => setScreen("setup")}>+ 新規見積</Button>
                </div>
              </div>

              <Card title="最近の見積" flush>
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <Th>見積番号</Th>
                      <Th>見積名称</Th>
                      <Th>宛先</Th>
                      <Th>担当者</Th>
                      <Th>最終更新日</Th>
                      <Th className="text-right">見積金額</Th>
                      <Th className="text-right">粗利率</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {SAMPLE_ESTIMATES.map((e) => {
                      const tone = marginTone(e.gm);
                      return (
                        <tr
                          key={e.id}
                          onClick={() => setScreen("estimate-items")}
                          className="cursor-pointer transition-colors hover:bg-bg"
                        >
                          <Td className="font-mono text-xs text-muted">{e.number}</Td>
                          <Td className="font-medium text-text">{e.title}</Td>
                          <Td className="text-text-secondary">{e.address}</Td>
                          <Td className="text-text-secondary">{e.pic}</Td>
                          <Td className="font-mono text-xs text-muted">{e.updated}</Td>
                          <Td className="text-right">
                            <div className="font-mono font-semibold text-text">
                              {formatYen(e.subtotal)}
                            </div>
                            <div className="font-mono text-[0.7rem] text-muted">
                              (消費税 {formatYen(e.tax)})
                            </div>
                          </Td>
                          <Td className="text-right font-mono font-semibold">
                            <span style={{ color: tone.color }}>
                              {tone.mark} {e.gm.toFixed(1)}%
                            </span>
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            </div>
          )}

          {screen === "master" && (
            <div className={masterTab === "company" ? formWrapClass : listWrapClass}>
              {masterTab === "company" ? (
                <Card title="自社情報">
                  <div className="flex flex-col gap-5">
                    <Field label="名称">
                      <input className="ui-input" defaultValue="サンプル建設株式会社" />
                    </Field>
                    <div className="grid grid-cols-3 gap-4">
                      <Field label="郵便番号">
                        <input className="ui-input" defaultValue="100-0001" />
                      </Field>
                      <Field label="住所" className="col-span-2">
                        <input
                          className="ui-input"
                          defaultValue="東京都千代田区サンプル町1-2-3"
                        />
                      </Field>
                    </div>
                  </div>
                </Card>
              ) : (
                <Card title="単位" description="明細で選択できる単位を管理します" flush>
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <Th className="w-24">並び順</Th>
                        <Th>名称</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {SAMPLE_UNITS.map((u, i) => (
                        <tr key={u.id}>
                          <Td className="font-mono text-xs text-text-secondary">{i + 1}</Td>
                          <Td>{u.name}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              )}
            </div>
          )}

          {screen === "setup" && (
            <div className={formWrapClass}>
              <Card title="新規見積作成">
                <div className="flex flex-col gap-5">
                  <Field label="見積タイトル" required>
                    <input className="ui-input" placeholder="例: A様邸 リフォーム工事" />
                  </Field>
                  <div className="flex justify-end gap-3 pt-2">
                    <Button variant="outline" onClick={() => setScreen("home")}>
                      キャンセル
                    </Button>
                    <Button onClick={() => setScreen("estimate-items")}>
                      見積作成へ進む →
                    </Button>
                  </div>
                </div>
              </Card>
            </div>
          )}
        </main>
      )}
    </div>
  );
}
