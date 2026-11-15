import { useState, type ChangeEvent, type KeyboardEvent } from "react"
import type { EstimateDraft } from "../types"

interface Props {
  estimateId: string | null
  draft: EstimateDraft | null
  onSaveAsTemplate: (name: string) => void
  onBack: () => void
}

interface LineItem {
  id: string
  level: number // 0=root, up to 4 (five levels)
  name: string
  workType: string
  workPlace: string
  memo1: string
  memo2: string
  quantity: number | ""
  unit: string
  costUnitPrice: number | ""
  costTotal: number
  estimateUnitPrice: number | ""
  estimateTotal: number
  grossMargin: number
  taxRate: number
  selected: boolean
}

const UNITS = ["式", "ケ所", "本", "台", "m", "m²", "m³", "個", "セット"]
const TAX_RATES = [10, 8, 0]
const WORK_TYPES = [
  "電気工事",
  "給排水工事",
  "空調工事",
  "左官工事",
  "大工工事",
  "塗装工事",
  "内装工事",
  "外構工事",
]
const WORK_PLACES = [
  "玄関",
  "リビング",
  "キッチン",
  "浴室",
  "洗面所",
  "トイレ",
  "廊下",
  "屋外",
]

function calcItem(item: LineItem): LineItem {
  const qty = typeof item.quantity === "number" ? item.quantity : 0
  const costUnit =
    typeof item.costUnitPrice === "number" ? item.costUnitPrice : 0
  const estUnit =
    typeof item.estimateUnitPrice === "number" ? item.estimateUnitPrice : 0
  const costTotal = qty * costUnit
  const estimateTotal = qty * estUnit
  const grossMargin =
    estimateTotal > 0
      ? Math.round(((estimateTotal - costTotal) / estimateTotal) * 1000) / 10
      : 0
  return { ...item, costTotal, estimateTotal, grossMargin }
}

const INITIAL_ITEMS: LineItem[] = [
  calcItem({
    id: "L1",
    level: 0,
    name: "電灯コンセント工事",
    workType: "電気工事",
    workPlace: "キッチン",
    memo1: "ELPA-22B",
    memo2: "",
    quantity: 2,
    unit: "ケ所",
    costUnitPrice: 7800,
    costTotal: 0,
    estimateUnitPrice: 11700,
    estimateTotal: 0,
    grossMargin: 0,
    taxRate: 10,
    selected: false,
  }),
  calcItem({
    id: "L2",
    level: 1,
    name: "電灯工事",
    workType: "電気工事",
    workPlace: "トイレ",
    memo1: "",
    memo2: "",
    quantity: 1,
    unit: "式",
    costUnitPrice: 50230,
    costTotal: 0,
    estimateUnitPrice: 75345,
    estimateTotal: 0,
    grossMargin: 0,
    taxRate: 10,
    selected: false,
  }),
  calcItem({
    id: "L3",
    level: 0,
    name: "給排水工事",
    workType: "給排水工事",
    workPlace: "洗面台",
    memo1: "",
    memo2: "",
    quantity: 1,
    unit: "式",
    costUnitPrice: 125000,
    costTotal: 0,
    estimateUnitPrice: 185000,
    estimateTotal: 0,
    grossMargin: 0,
    taxRate: 10,
    selected: false,
  }),
]

export default function NewEstimateScreen({
  estimateId,
  draft,
  onSaveAsTemplate,
  onBack,
}: Props) {
  const [activeTab, setActiveTab] = useState<"basic" | "items" | "settings">(
    "basic",
  )
  const [items, setItems] = useState<LineItem[]>(() =>
    estimateId || draft?.templateId
      ? INITIAL_ITEMS.map((item) => ({ ...item }))
      : [],
  )
  const [defaultTaxRate, setDefaultTaxRate] = useState(10)
  const [saved, setSaved] = useState(false)
  const [actionMessage, setActionMessage] = useState("")
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null)
  const [dragTarget, setDragTarget] = useState<{
    id: string
    position: "before" | "after"
  } | null>(null)

  // Basic info state
  const [form, setForm] = useState({
    title: estimateId
      ? "渋谷区マンション改修工事 電気設備見積"
      : (draft?.title ?? ""),
    number: estimateId
      ? "EST-2024-089"
      : `EST-2024-${String(Math.floor(Math.random() * 900) + 90).padStart(3, "0")}`,
    date: new Date().toISOString().slice(0, 10),
    client: estimateId ? "株式会社東京建設" : "",
    projectName: estimateId ? "渋谷区マンション改修工事" : "",
    assignee: "山田 太郎",
    workPeriod: "2024-10-01 〜 2024-12-31",
    expiry: "2024-10-31",
    note: "",
  })

  const updateItem = (id: string, patch: Partial<LineItem>) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? calcItem({ ...item, ...patch }) : item,
      ),
    )
  }

  const createItem = (level: number): LineItem =>
    calcItem({
      id: `L${Date.now()}`,
      level,
      name: "",
      workType: "",
      workPlace: "",
      memo1: "",
      memo2: "",
      quantity: 1,
      unit: "式",
      costUnitPrice: 0,
      costTotal: 0,
      estimateUnitPrice: 0,
      estimateTotal: 0,
      grossMargin: 0,
      taxRate: defaultTaxRate,
      selected: false,
    })

  const addRootItem = () => {
    setItems((prev) => [...prev, createItem(0)])
  }

  const addChildItem = () => {
    setItems((prev) => {
      const selectedIndex = prev.findIndex((item) => item.selected)
      if (selectedIndex < 0 || prev[selectedIndex].level >= 4) return prev

      const next = prev.map((item) => ({ ...item, selected: false }))
      next.splice(
        selectedIndex + 1,
        0,
        createItem(prev[selectedIndex].level + 1),
      )
      return next
    })
  }

  const showActionMessage = (message: string) => {
    setActionMessage(message)
    window.setTimeout(() => setActionMessage(""), 2400)
  }

  const copyEstimate = () => {
    setForm((current) => ({
      ...current,
      title: current.title ? `${current.title}（コピー）` : "見積（コピー）",
      number: `EST-2024-${String(Math.floor(Math.random() * 900) + 90).padStart(3, "0")}`,
      date: new Date().toISOString().slice(0, 10),
    }))
    showActionMessage("見積情報をコピーしました")
  }

  const saveAsTemplate = () => {
    onSaveAsTemplate(form.title)
    showActionMessage("テンプレートとして保存しました")
  }

  const moveItem = (targetId: string, position: "before" | "after") => {
    if (!draggedItemId || draggedItemId === targetId) return
    setItems((current) => {
      const sourceIndex = current.findIndex((item) => item.id === draggedItemId)
      const targetIndex = current.findIndex((item) => item.id === targetId)
      if (sourceIndex < 0 || targetIndex < 0) return current

      const next = [...current]
      const [moved] = next.splice(sourceIndex, 1)
      const adjustedTargetIndex = next.findIndex((item) => item.id === targetId)
      next.splice(
        adjustedTargetIndex + (position === "after" ? 1 : 0),
        0,
        moved,
      )
      return next
    })
    setDraggedItemId(null)
    setDragTarget(null)
  }

  const selectedItems = items.filter((item) => item.selected)
  const selectedItem = selectedItems.length === 1 ? selectedItems[0] : undefined
  const canAddChild = Boolean(selectedItem && selectedItem.level < 4)

  const removeSelected = () => {
    setItems((prev) => prev.filter((i) => !i.selected))
  }

  const totalCost = items.reduce((s, i) => s + i.costTotal, 0)
  const totalEstimate = items.reduce((s, i) => s + i.estimateTotal, 0)
  const totalTax = Math.round(
    items.reduce((s, i) => s + i.estimateTotal * (i.taxRate / 100), 0),
  )
  const totalWithTax = totalEstimate + totalTax
  const overallMargin =
    totalEstimate > 0
      ? (((totalEstimate - totalCost) / totalEstimate) * 100).toFixed(1)
      : "0.0"

  const handleSave = () => {
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleGridKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    if (
      !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)
    )
      return

    const target = event.target as HTMLElement
    const row = Number(target.dataset.gridRow)
    const column = Number(target.dataset.gridColumn)
    if (!Number.isInteger(row) || !Number.isInteger(column)) return

    const nextRow =
      row + (event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0)
    const nextColumn =
      column +
      (event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0)
    const nextControl = event.currentTarget.querySelector<HTMLElement>(
      `[data-grid-row="${nextRow}"][data-grid-column="${nextColumn}"]`,
    )

    if (nextControl) {
      event.preventDefault()
      nextControl.focus()
    }
  }

  const InputField = ({
    label,
    value,
    onChange,
    type = "text",
    half = false,
  }: {
    label: string
    value: string
    onChange: (v: string) => void
    type?: string
    half?: boolean
  }) => (
    <div className={half ? "col-span-1" : "col-span-2"}>
      <label
        className="block text-xs font-medium mb-1.5"
        style={{ color: "var(--color-text-secondary)" }}
      >
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2.5 text-sm rounded-lg outline-none transition-all"
        style={{
          border: "1.5px solid var(--color-border)",
          background: "var(--color-surface)",
          color: "var(--color-text)",
          fontFamily: "var(--font-jp)",
        }}
        onFocus={(e) => (e.target.style.borderColor = "var(--color-primary)")}
        onBlur={(e) => (e.target.style.borderColor = "var(--color-border)")}
      />
    </div>
  )

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: "var(--color-bg)" }}
    >
      {/* Header */}
      <header
        style={{
          background: "var(--color-surface)",
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        <div className="max-w-screen-xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={onBack}
              className="flex items-center gap-2 text-sm"
              style={{ color: "var(--color-text-secondary)" }}
            >
              ← ホーム
            </button>
            <div
              style={{
                width: 1,
                height: 18,
                background: "var(--color-border)",
              }}
            />
            <h1
              className="font-semibold text-sm"
              style={{ color: "var(--color-text)" }}
            >
              {estimateId ? "見積編集" : "新規見積作成"}
            </h1>
            {form.number && (
              <span
                className="text-xs px-2 py-1 rounded"
                style={{
                  background: "var(--color-bg)",
                  color: "var(--color-muted)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {form.number}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {estimateId && actionMessage && (
              <span
                className="text-xs"
                style={{ color: "var(--color-accent)" }}
                role="status"
              >
                {actionMessage}
              </span>
            )}
            {estimateId && (
              <button
                type="button"
                onClick={saveAsTemplate}
                className="px-4 py-2 text-sm font-medium rounded-lg"
                style={{
                  border: "1.5px solid var(--color-border)",
                  color: "var(--color-primary)",
                  background: "var(--color-surface)",
                }}
              >
                テンプレートとして保存
              </button>
            )}
            <button
              className="px-4 py-2 text-sm rounded-lg"
              style={{
                border: "1.5px solid var(--color-border)",
                color: "var(--color-text-secondary)",
              }}
            >
              PDFプレビュー
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 text-sm font-semibold rounded-lg text-white transition-colors"
              style={{
                background: saved
                  ? "var(--color-accent)"
                  : "var(--color-primary)",
              }}
            >
              {saved ? "保存しました ✓" : "保存"}
            </button>
          </div>
        </div>
      </header>

      {/* Summary bar */}
      <div style={{ background: "var(--color-primary)" }}>
        <div className="max-w-screen-xl mx-auto px-6 py-3 flex items-center gap-8">
          {[
            { label: "原価合計", value: `¥${totalCost.toLocaleString()}` },
            {
              label: "見積金額（税抜）",
              value: `¥${totalEstimate.toLocaleString()}`,
            },
            { label: "消費税額", value: `¥${totalTax.toLocaleString()}` },
            {
              label: "見積金額（税込）",
              value: `¥${totalWithTax.toLocaleString()}`,
              highlight: true,
            },
            { label: "粗利率", value: `${overallMargin}%`, margin: true },
          ].map((s) => (
            <div key={s.label} className="flex items-center gap-2">
              <span
                className="text-xs"
                style={{ color: "rgba(255,255,255,0.5)" }}
              >
                {s.label}
              </span>
              <span
                className="font-bold text-sm"
                style={{
                  color: s.margin
                    ? parseFloat(overallMargin) >= 50
                      ? "#4ADE80"
                      : parseFloat(overallMargin) >= 45
                        ? "#FCD34D"
                        : "#F87171"
                    : s.highlight
                      ? "#FFFFFF"
                      : "rgba(255,255,255,0.75)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {s.value}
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
        <div className="max-w-screen-xl mx-auto px-6 flex gap-0">
          {([
            ["basic", "基本情報"],
            ["items", "明細"],
            ["settings", "設定"],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className="px-5 py-3.5 text-sm font-medium transition-colors border-b-2"
              style={{
                borderColor:
                  activeTab === key ? "var(--color-primary)" : "transparent",
                color:
                  activeTab === key
                    ? "var(--color-primary)"
                    : "var(--color-muted)",
                background: "transparent",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <main className="flex-1 max-w-screen-xl mx-auto w-full px-6 py-8">
        {/* Basic info tab */}
        {activeTab === "basic" && (
          <div className="max-w-2xl">
            <div
              className="rounded-xl p-6"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
              }}
            >
              <div className="flex items-center justify-between mb-6">
                <h2
                  className="font-semibold text-sm"
                  style={{ color: "var(--color-text)" }}
                >
                  基本情報
                </h2>
                <div className="flex items-center gap-2">
                  {actionMessage && (
                    <span
                      className="text-xs"
                      style={{ color: "var(--color-accent)" }}
                      role="status"
                    >
                      {actionMessage}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={copyEstimate}
                    className="px-3 py-2 text-xs font-medium rounded-lg"
                    style={{
                      border: "1px solid var(--color-border)",
                      color: "var(--color-primary)",
                      background: "var(--color-surface)",
                    }}
                  >
                    見積をコピー
                  </button>
                  {!estimateId && (
                    <button
                      type="button"
                      onClick={saveAsTemplate}
                      className="px-3 py-2 text-xs font-medium rounded-lg"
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
                  value={form.title}
                  onChange={(v) => setForm((f) => ({ ...f, title: v }))}
                />
                <InputField
                  label="見積番号"
                  value={form.number}
                  onChange={(v) => setForm((f) => ({ ...f, number: v }))}
                  half
                />
                <InputField
                  label="見積作成日"
                  value={form.date}
                  onChange={(v) => setForm((f) => ({ ...f, date: v }))}
                  type="date"
                  half
                />
                <InputField
                  label="宛先"
                  value={form.client}
                  onChange={(v) => setForm((f) => ({ ...f, client: v }))}
                />
                <InputField
                  label="工事名"
                  value={form.projectName}
                  onChange={(v) => setForm((f) => ({ ...f, projectName: v }))}
                />
                <InputField
                  label="担当者"
                  value={form.assignee}
                  onChange={(v) => setForm((f) => ({ ...f, assignee: v }))}
                  half
                />
                <InputField
                  label="工事期間"
                  value={form.workPeriod}
                  onChange={(v) => setForm((f) => ({ ...f, workPeriod: v }))}
                  half
                />
                <InputField
                  label="見積有効期限"
                  value={form.expiry}
                  onChange={(v) => setForm((f) => ({ ...f, expiry: v }))}
                  type="date"
                  half
                />
                <div className="col-span-2">
                  <label
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: "var(--color-text-secondary)" }}
                  >
                    備考
                  </label>
                  <textarea
                    value={form.note}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, note: e.target.value }))
                    }
                    rows={3}
                    className="w-full px-3 py-2.5 text-sm rounded-lg outline-none resize-none"
                    style={{
                      border: "1.5px solid var(--color-border)",
                      background: "var(--color-surface)",
                      color: "var(--color-text)",
                      fontFamily: "var(--font-jp)",
                    }}
                    onFocus={(e) =>
                      (e.target.style.borderColor = "var(--color-primary)")
                    }
                    onBlur={(e) =>
                      (e.target.style.borderColor = "var(--color-border)")
                    }
                    placeholder="特記事項や条件などを入力してください"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Settings tab */}
        {activeTab === "settings" && (
          <div className="max-w-lg">
            <div
              className="rounded-xl p-6"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
              }}
            >
              <h2
                className="font-semibold text-sm mb-1"
                style={{ color: "var(--color-text)" }}
              >
                デフォルト税率
              </h2>
              <p
                className="text-xs mb-6"
                style={{ color: "var(--color-muted)" }}
              >
                新規明細の税率を一括指定します。各明細ごとに個別設定もできます。
              </p>
              <div className="flex gap-3">
                {TAX_RATES.map((r) => (
                  <button
                    key={r}
                    onClick={() => setDefaultTaxRate(r)}
                    className="px-5 py-2.5 rounded-lg text-sm font-medium transition-all"
                    style={{
                      background:
                        defaultTaxRate === r
                          ? "var(--color-primary)"
                          : "var(--color-bg)",
                      color:
                        defaultTaxRate === r ? "#fff" : "var(--color-text)",
                      border: `1.5px solid ${
                        defaultTaxRate === r
                          ? "var(--color-primary)"
                          : "var(--color-border)"
                      }`,
                    }}
                  >
                    {r === 0 ? "非課税" : `${r}%`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Items tab */}
        {activeTab === "items" && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <button
                  onClick={addRootItem}
                  className="px-3 py-2 text-xs font-medium rounded-lg text-white flex items-center gap-1.5"
                  style={{ background: "var(--color-primary)" }}
                >
                  + 親項目を追加
                </button>
                <button
                  onClick={addChildItem}
                  disabled={!canAddChild}
                  className="px-3 py-2 text-xs font-medium rounded-lg flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    border: "1.5px solid var(--color-border)",
                    color: "var(--color-text)",
                  }}
                  title={
                    selectedItem?.level === 4
                      ? "階層は最大5階層です"
                      : selectedItems.length > 1
                        ? "子項目を追加する項目を1つだけ選択してください"
                        : "選択した項目の直下に追加"
                  }
                >
                  + 子項目を追加
                </button>
                {items.some((i) => i.selected) && (
                  <button
                    onClick={removeSelected}
                    className="px-3 py-2 text-xs font-medium rounded-lg"
                    style={{
                      color: "var(--color-danger)",
                      border: "1.5px solid var(--color-danger)",
                    }}
                  >
                    選択を削除
                  </button>
                )}
              </div>
              <p className="text-xs" style={{ color: "var(--color-muted)" }}>
                左端のハンドルをドラッグして並べ替え
              </p>
            </div>

            <div
              className="rounded-xl overflow-hidden"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
              }}
            >
              <div className="overflow-x-auto">
                <table
                  className="text-xs"
                  style={{ minWidth: 1400, width: "100%" }}
                  onKeyDown={handleGridKeyDown}
                >
                  <thead>
                    <tr style={{ background: "var(--color-bg)" }}>
                      <th
                        className="px-3 py-3 w-8"
                        style={{
                          borderBottom: "1px solid var(--color-border)",
                        }}
                      ></th>
                      <th
                        className="px-3 py-3 text-left font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 180,
                        }}
                      >
                        項目名
                      </th>
                      <th
                        className="px-3 py-3 text-left font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 110,
                        }}
                      >
                        工事種類
                      </th>
                      <th
                        className="px-3 py-3 text-left font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 90,
                        }}
                      >
                        工事場所
                      </th>
                      <th
                        className="px-3 py-3 text-left font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 90,
                        }}
                      >
                        摘要
                      </th>
                      <th
                        className="px-3 py-3 text-left font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 90,
                        }}
                      >
                        備考
                      </th>
                      <th
                        className="px-3 py-3 text-right font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 60,
                        }}
                      >
                        数量
                      </th>
                      <th
                        className="px-3 py-3 text-left font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 60,
                        }}
                      >
                        単位
                      </th>
                      <th
                        className="px-3 py-3 text-right font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 90,
                        }}
                      >
                        原単価
                      </th>
                      <th
                        className="px-3 py-3 text-right font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 90,
                        }}
                      >
                        原価
                      </th>
                      <th
                        className="px-3 py-3 text-right font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 90,
                        }}
                      >
                        見積単価
                      </th>
                      <th
                        className="px-3 py-3 text-right font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 100,
                        }}
                      >
                        見積価格
                      </th>
                      <th
                        className="px-3 py-3 text-right font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 70,
                        }}
                      >
                        粗利率
                      </th>
                      <th
                        className="px-3 py-3 text-center font-medium whitespace-nowrap"
                        style={{
                          color: "var(--color-muted)",
                          borderBottom: "1px solid var(--color-border)",
                          minWidth: 60,
                        }}
                      >
                        税率
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <ItemRow
                        key={item.id}
                        item={item}
                        rowIndex={idx}
                        isLast={idx === items.length - 1}
                        onChange={(patch) => updateItem(item.id, patch)}
                        units={UNITS}
                        taxRates={TAX_RATES}
                        isDragging={draggedItemId === item.id}
                        dropPosition={
                          dragTarget?.id === item.id
                            ? dragTarget.position
                            : null
                        }
                        onDragStart={() => setDraggedItemId(item.id)}
                        onDragOver={(position) =>
                          setDragTarget({ id: item.id, position })
                        }
                        onDrop={(position) => moveItem(item.id, position)}
                        onDragEnd={() => {
                          setDraggedItemId(null)
                          setDragTarget(null)
                        }}
                      />
                    ))}
                  </tbody>
                  <tfoot>
                    <tr
                      style={{
                        background: "var(--color-bg)",
                        borderTop: "2px solid var(--color-border)",
                      }}
                    >
                      <td
                        colSpan={9}
                        className="px-4 py-3 text-xs font-semibold text-right"
                        style={{ color: "var(--color-text-secondary)" }}
                      >
                        合計
                      </td>
                      <td
                        className="px-3 py-3 text-right font-semibold"
                        style={{
                          color: "var(--color-text)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        ¥{totalCost.toLocaleString()}
                      </td>
                      <td />
                      <td
                        className="px-3 py-3 text-right font-bold"
                        style={{
                          color: "var(--color-primary)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        ¥{totalEstimate.toLocaleString()}
                      </td>
                      <td
                        className="px-3 py-3 text-right font-semibold"
                        style={{
                          fontFamily: "var(--font-mono)",
                          color:
                            parseFloat(overallMargin) >= 50
                              ? "var(--color-accent)"
                              : parseFloat(overallMargin) >= 45
                                ? "var(--color-text)"
                                : "var(--color-warning)",
                        }}
                      >
                        {overallMargin}%
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

function ItemRow({
  item,
  rowIndex,
  isLast,
  onChange,
  units,
  taxRates,
  isDragging,
  dropPosition,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  item: LineItem
  rowIndex: number
  isLast: boolean
  onChange: (p: Partial<LineItem>) => void
  units: string[]
  taxRates: number[]
  isDragging: boolean
  dropPosition: "before" | "after" | null
  onDragStart: () => void
  onDragOver: (position: "before" | "after") => void
  onDrop: (position: "before" | "after") => void
  onDragEnd: () => void
}) {
  const cellStyle = {
    borderBottom: isLast ? "none" : "1px solid var(--color-border)",
    paddingLeft: item.level > 0 ? 16 + item.level * 14 : undefined,
    background: item.selected
      ? "var(--color-accent-light)"
      : item.level > 0
        ? "var(--color-bg)"
        : "transparent",
  }

  const editInput = (
    val: string | number,
    key: keyof LineItem,
    columnIndex: number,
    numeric = false,
    options?: {
      price?: boolean
      multiline?: boolean
    },
  ) => (
    <ItemInput
      value={val}
      onChange={(value) => onChange({ [key]: value } as Partial<LineItem>)}
      numeric={numeric}
      price={options?.price}
      multiline={options?.multiline}
      rowIndex={rowIndex}
      columnIndex={columnIndex}
    />
  )

  return (
    <tr
      style={{
        opacity: isDragging ? 0.45 : 1,
        borderTop:
          dropPosition === "before"
            ? "2px solid var(--color-accent)"
            : undefined,
        borderBottom:
          dropPosition === "after"
            ? "2px solid var(--color-accent)"
            : undefined,
      }}
      onDragOver={(event) => {
        event.preventDefault()
        const bounds = event.currentTarget.getBoundingClientRect()
        onDragOver(
          event.clientY < bounds.top + bounds.height / 2 ? "before" : "after",
        )
      }}
      onDrop={(event) => {
        event.preventDefault()
        const bounds = event.currentTarget.getBoundingClientRect()
        onDrop(
          event.clientY < bounds.top + bounds.height / 2 ? "before" : "after",
        )
      }}
    >
      <td className="px-2 py-2.5 text-center" style={cellStyle}>
        <div className="flex items-center justify-center gap-2">
          <span
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move"
              event.dataTransfer.setData("text/plain", item.id)
              onDragStart()
            }}
            onDragEnd={onDragEnd}
            className="cursor-grab active:cursor-grabbing select-none"
            style={{ color: "var(--color-muted)" }}
            title="ドラッグして並べ替え"
            aria-label={`${item.name || "名称未設定の項目"}を並べ替え`}
          >
            <DragHandleIcon />
          </span>
          <input
            type="checkbox"
            checked={item.selected}
            onChange={(e) => onChange({ selected: e.target.checked })}
            style={{ accentColor: "var(--color-primary)" }}
          />
        </div>
      </td>
      <td
        className="px-3 py-2.5"
        style={{
          ...cellStyle,
          paddingLeft: item.level > 0 ? 16 + item.level * 14 : undefined,
        }}
      >
        <div className="flex items-center gap-1">
          {item.level > 0 && (
            <span
              style={{ color: "var(--color-border-strong)", marginRight: 4 }}
            >
              └
            </span>
          )}
          {editInput(item.name, "name", 0)}
        </div>
      </td>
      <td className="px-3 py-2.5" style={cellStyle}>
        <EditableComboBox
          value={item.workType}
          onChange={(value) => onChange({ workType: value })}
          options={WORK_TYPES}
          rowIndex={rowIndex}
          columnIndex={1}
          label="工事種類"
        />
      </td>
      <td className="px-3 py-2.5" style={cellStyle}>
        <EditableComboBox
          value={item.workPlace}
          onChange={(value) => onChange({ workPlace: value })}
          options={WORK_PLACES}
          rowIndex={rowIndex}
          columnIndex={2}
          label="工事場所"
        />
      </td>
      <td className="px-3 py-2.5" style={cellStyle}>
        {editInput(item.memo2, "memo2", 3)}
      </td>
      <td className="px-3 py-2.5" style={cellStyle}>
        {editInput(item.memo1, "memo1", 4, false, { multiline: true })}
      </td>
      <td className="px-3 py-2.5 text-right" style={cellStyle}>
        {editInput(item.quantity, "quantity", 5, true)}
      </td>
      <td className="px-3 py-2.5" style={cellStyle}>
        <select
          value={item.unit}
          onChange={(e) => onChange({ unit: e.target.value })}
          data-grid-row={rowIndex}
          data-grid-column={6}
          className="estimate-grid-field w-full bg-transparent outline-none text-xs cursor-pointer"
          style={{ color: "var(--color-text)", fontFamily: "var(--font-jp)" }}
        >
          {units.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </td>
      <td className="px-3 py-2.5 text-right" style={cellStyle}>
        {editInput(item.costUnitPrice, "costUnitPrice", 7, true, {
          price: true,
        })}
      </td>
      <td
        className="px-3 py-2.5 text-right"
        style={{
          ...cellStyle,
          fontFamily: "var(--font-mono)",
          color: "var(--color-text-secondary)",
        }}
      >
        ¥{item.costTotal.toLocaleString()}
      </td>
      <td className="px-3 py-2.5 text-right" style={cellStyle}>
        {editInput(item.estimateUnitPrice, "estimateUnitPrice", 8, true, {
          price: true,
        })}
      </td>
      <td
        className="px-3 py-2.5 text-right font-semibold"
        style={{
          ...cellStyle,
          fontFamily: "var(--font-mono)",
          color: "var(--color-primary)",
        }}
      >
        ¥{item.estimateTotal.toLocaleString()}
      </td>
      <td
        className="px-3 py-2.5 text-right font-semibold"
        style={{
          ...cellStyle,
          fontFamily: "var(--font-mono)",
          color:
            item.grossMargin >= 50
              ? "var(--color-accent)"
              : item.grossMargin >= 45
                ? "var(--color-text)"
                : "#E67E22",
        }}
      >
        {item.grossMargin.toFixed(1)}%
      </td>
      <td className="px-3 py-2.5 text-center" style={cellStyle}>
        <select
          value={item.taxRate}
          onChange={(e) => onChange({ taxRate: Number(e.target.value) })}
          data-grid-row={rowIndex}
          data-grid-column={9}
          className="estimate-grid-field bg-transparent outline-none text-xs text-center cursor-pointer"
          style={{ color: "var(--color-text)" }}
        >
          {taxRates.map((r) => (
            <option key={r} value={r}>
              {r === 0 ? "非課税" : `${r}%`}
            </option>
          ))}
        </select>
      </td>
    </tr>
  )
}

function ItemInput({
  value,
  onChange,
  numeric = false,
  price = false,
  multiline = false,
  rowIndex,
  columnIndex,
}: {
  value: string | number
  onChange: (value: string | number) => void
  numeric?: boolean
  price?: boolean
  multiline?: boolean
  rowIndex: number
  columnIndex: number
}) {
  const [focused, setFocused] = useState(false)
  const displayValue =
    price && !focused && typeof value === "number"
      ? value.toLocaleString("ja-JP")
      : value
  const sharedProps = {
    value: displayValue,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (price) {
        const digits = event.target.value.replace(/\D/g, "")
        onChange(digits === "" ? "" : Number.parseInt(digits, 10))
        return
      }
      onChange(
        numeric
          ? event.target.value === ""
            ? ""
            : Number(event.target.value)
          : event.target.value,
      )
    },
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    "data-grid-row": rowIndex,
    "data-grid-column": columnIndex,
    className: "estimate-grid-field w-full bg-transparent outline-none text-xs",
    style: {
      color: "var(--color-text)",
      fontFamily: numeric ? "var(--font-mono)" : "var(--font-jp)",
      textAlign: numeric ? "right" as const : "left" as const,
      minWidth: 0,
    },
  }

  if (multiline) {
    return (
      <textarea
        {...sharedProps}
        rows={2}
        className={`${sharedProps.className} resize-none leading-5`}
      />
    )
  }

  return (
    <input
      {...sharedProps}
      type={numeric && !price ? "number" : "text"}
      inputMode={price ? "numeric" : undefined}
    />
  )
}

function EditableComboBox({
  value,
  onChange,
  options,
  rowIndex,
  columnIndex,
  label,
}: {
  value: string
  onChange: (value: string) => void
  options: string[]
  rowIndex: number
  columnIndex: number
  label: string
}) {
  return (
    <div className="estimate-grid-combo flex w-full items-center">
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        data-grid-row={rowIndex}
        data-grid-column={columnIndex}
        className="min-w-0 flex-1 bg-transparent outline-none text-xs"
        style={{ color: "var(--color-text)", fontFamily: "var(--font-jp)" }}
        aria-label={label}
      />
      <select
        value=""
        onChange={(event) => onChange(event.target.value)}
        className="w-6 shrink-0 bg-transparent text-xs cursor-pointer outline-none"
        style={{ color: "var(--color-muted)" }}
        aria-label={`${label}の登録項目を表示`}
        title={`${label}の登録項目を表示`}
      >
        <option value="" disabled>
          選択
        </option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  )
}

function DragHandleIcon() {
  return (
    <svg
      width="14"
      height="18"
      viewBox="0 0 14 18"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="4" cy="4" r="1.2" fill="currentColor" />
      <circle cx="10" cy="4" r="1.2" fill="currentColor" />
      <circle cx="4" cy="9" r="1.2" fill="currentColor" />
      <circle cx="10" cy="9" r="1.2" fill="currentColor" />
      <circle cx="4" cy="14" r="1.2" fill="currentColor" />
      <circle cx="10" cy="14" r="1.2" fill="currentColor" />
    </svg>
  )
}
