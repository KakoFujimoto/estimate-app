import { useState } from "react"

interface Props {
  onNewEstimate: () => void
  onMaster: () => void
  onEdit: (id: string) => void
  onLogout: () => void
}

const RECENT_ESTIMATES = [
  {
    id: "EST-2024-089",
    name: "渋谷区マンション改修工事 電気設備見積",
    client: "株式会社東京建設",
    assignee: "山田 太郎",
    updatedAt: "2024-09-18",
    amount: 2850000,
    tax: 285000,
    grossMargin: 48.2,
  },
  {
    id: "EST-2024-088",
    name: "新宿オフィスビル空調工事",
    client: "新宿不動産管理株式会社",
    assignee: "鈴木 花子",
    updatedAt: "2024-09-17",
    amount: 5420000,
    tax: 542000,
    grossMargin: 52.1,
  },
  {
    id: "EST-2024-087",
    name: "品川区戸建住宅 給排水工事",
    client: "田中様",
    assignee: "佐藤 健一",
    updatedAt: "2024-09-15",
    amount: 780000,
    tax: 78000,
    grossMargin: 44.8,
  },
  {
    id: "EST-2024-086",
    name: "池袋商業施設 照明改修工事",
    client: "株式会社サンライズ商事",
    assignee: "山田 太郎",
    updatedAt: "2024-09-14",
    amount: 3210000,
    tax: 321000,
    grossMargin: 49.5,
  },
  {
    id: "EST-2024-085",
    name: "江東区工場 電力設備増設工事",
    client: "東和製造株式会社",
    assignee: "高橋 誠",
    updatedAt: "2024-09-12",
    amount: 8900000,
    tax: 890000,
    grossMargin: 55.3,
  },
]

type Estimate = typeof RECENT_ESTIMATES[number]

export default function HomeScreen({
  onNewEstimate,
  onMaster,
  onEdit,
  onLogout,
}: Props) {
  const [searchQuery, setSearchQuery] = useState("")
  const [estimates, setEstimates] = useState(RECENT_ESTIMATES)
  const [trashedEstimates, setTrashedEstimates] = useState<Estimate[]>([])
  const [showTrash, setShowTrash] = useState(false)

  const displayedEstimates = showTrash ? trashedEstimates : estimates
  const filtered = displayedEstimates.filter(
    (e) =>
      e.name.includes(searchQuery) ||
      e.client.includes(searchQuery) ||
      e.assignee.includes(searchQuery),
  )

  const moveToTrash = (id: string, name: string) => {
    if (window.confirm(`「${name}」をゴミ箱へ移動しますか？`)) {
      const target = estimates.find((estimate) => estimate.id === id)
      if (!target) return
      setEstimates((current) =>
        current.filter((estimate) => estimate.id !== id),
      )
      setTrashedEstimates((current) => [target, ...current])
    }
  }

  const restoreEstimate = (id: string) => {
    const target = trashedEstimates.find((estimate) => estimate.id === id)
    if (!target) return
    setTrashedEstimates((current) =>
      current.filter((estimate) => estimate.id !== id),
    )
    setEstimates((current) => [target, ...current])
  }

  const permanentlyDelete = (id: string, name: string) => {
    if (
      window.confirm(
        `「${name}」を完全に削除しますか？\nこの操作は取り消せません。`,
      )
    ) {
      setTrashedEstimates((current) =>
        current.filter((estimate) => estimate.id !== id),
      )
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: "var(--color-bg)" }}
    >
      {/* Header */}
      <header
        className="sticky top-0 z-10"
        style={{
          background: "var(--color-surface)",
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-6 h-6 rounded"
              style={{ background: "var(--color-accent)" }}
            />
            <span
              className="font-bold text-base"
              style={{
                color: "var(--color-primary)",
                fontFamily: "var(--font-sans)",
              }}
            >
              EstiPro
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span
              className="text-sm"
              style={{ color: "var(--color-text-secondary)" }}
            >
              山田 太郎
            </span>
            <button
              onClick={onLogout}
              className="text-xs px-3 py-1.5 rounded"
              style={{
                border: "1px solid var(--color-border)",
                color: "var(--color-text-secondary)",
                background: "transparent",
              }}
            >
              ログアウト
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-8">
        {/* Page title + actions */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1
              className="text-2xl font-bold"
              style={{
                color: "var(--color-text)",
                fontFamily: "var(--font-jp)",
              }}
            >
              ホーム
            </h1>
            <p
              className="text-sm mt-0.5"
              style={{ color: "var(--color-text-secondary)" }}
            >
              直近の見積を確認・管理できます
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onMaster}
              className="px-4 py-2 text-sm font-medium rounded-lg transition-colors"
              style={{
                border: "1.5px solid var(--color-border)",
                color: "var(--color-text)",
                background: "var(--color-surface)",
              }}
            >
              マスタ管理
            </button>
            <button
              onClick={onNewEstimate}
              className="px-4 py-2 text-sm font-semibold rounded-lg text-white flex items-center gap-2"
              style={{ background: "var(--color-primary)" }}
            >
              <span style={{ fontSize: "1.1rem", lineHeight: 1 }}>+</span>
              新規見積
            </button>
          </div>
        </div>

        {/* Recent estimates */}
        <div
          className="rounded-xl overflow-hidden"
          style={{
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
          }}
        >
          <div
            className="px-6 py-4 flex items-center justify-between gap-4"
            style={{ borderBottom: "1px solid var(--color-border)" }}
          >
            <div>
              <h2
                className="font-semibold text-sm"
                style={{ color: "var(--color-text)" }}
              >
                {showTrash ? "ゴミ箱" : "最近の見積"}
              </h2>
              {showTrash && (
                <p
                  className="text-xs mt-1"
                  style={{ color: "var(--color-muted)" }}
                >
                  削除した見積を復元、または完全に削除できます
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="見積名・取引先・担当者で検索"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="text-xs px-3 py-2 rounded-lg outline-none w-64"
                style={{
                  border: "1px solid var(--color-border)",
                  background: "var(--color-bg)",
                  color: "var(--color-text)",
                  fontFamily: "var(--font-jp)",
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setShowTrash((current) => !current)
                  setSearchQuery("")
                }}
                className="px-3 py-2 text-xs font-medium rounded-lg flex items-center gap-2 whitespace-nowrap"
                style={{
                  border: "1px solid var(--color-border)",
                  color: showTrash
                    ? "var(--color-primary)"
                    : "var(--color-text-secondary)",
                  background: showTrash
                    ? "var(--color-accent-light)"
                    : "var(--color-surface)",
                }}
              >
                {showTrash ? <BackIcon /> : <TrashIcon />}
                {showTrash
                  ? "見積一覧に戻る"
                  : `ゴミ箱を見る${
                      trashedEstimates.length
                        ? `（${trashedEstimates.length}）`
                        : ""
                    }`}
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: "var(--color-bg)" }}>
                  {[
                    "見積番号",
                    "見積名称",
                    "宛先",
                    "担当者",
                    "最終更新日",
                    "見積金額",
                    "粗利率",
                    "操作",
                  ].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-xs font-medium"
                      style={{
                        color: "var(--color-muted)",
                        borderBottom: "1px solid var(--color-border)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((est, i) => (
                  <tr
                    key={est.id}
                    className={`group transition-colors ${
                      showTrash ? "" : "cursor-pointer"
                    }`}
                    style={{
                      borderBottom:
                        i < filtered.length - 1
                          ? "1px solid var(--color-border)"
                          : "none",
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.background = "var(--color-bg)")
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.background = "transparent")
                    }
                    onClick={() => {
                      if (!showTrash) onEdit(est.id)
                    }}
                  >
                    <td
                      className="px-4 py-4 whitespace-nowrap"
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: "0.75rem",
                        color: "var(--color-muted)",
                      }}
                    >
                      {est.id}
                    </td>
                    <td className="px-4 py-4 max-w-xs">
                      <div
                        className="font-medium text-sm truncate"
                        style={{ color: "var(--color-text)" }}
                      >
                        {est.name}
                      </div>
                    </td>
                    <td
                      className="px-4 py-4 whitespace-nowrap text-sm"
                      style={{ color: "var(--color-text-secondary)" }}
                    >
                      {est.client}
                    </td>
                    <td
                      className="px-4 py-4 whitespace-nowrap text-sm"
                      style={{ color: "var(--color-text-secondary)" }}
                    >
                      {est.assignee}
                    </td>
                    <td
                      className="px-4 py-4 whitespace-nowrap"
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: "0.75rem",
                        color: "var(--color-muted)",
                      }}
                    >
                      {est.updatedAt}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-right">
                      <div
                        className="font-semibold text-sm"
                        style={{
                          color: "var(--color-text)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        ¥{est.amount.toLocaleString()}
                      </div>
                      <div
                        style={{
                          fontSize: "0.7rem",
                          color: "var(--color-muted)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        (消費税 ¥{est.tax.toLocaleString()})
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-right">
                      <span
                        className="font-semibold text-sm"
                        style={{
                          fontFamily: "var(--font-mono)",
                          color:
                            est.grossMargin >= 50
                              ? "var(--color-accent)"
                              : est.grossMargin >= 45
                                ? "var(--color-text)"
                                : "var(--color-warning)",
                        }}
                      >
                        {est.grossMargin.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        {showTrash ? (
                          <>
                            <button
                              type="button"
                              className="px-2.5 py-1.5 text-xs font-medium rounded-lg"
                              style={{
                                color: "var(--color-accent)",
                                border: "1px solid var(--color-border)",
                              }}
                              onClick={(event) => {
                                event.stopPropagation()
                                restoreEstimate(est.id)
                              }}
                            >
                              復元
                            </button>
                            <button
                              type="button"
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors"
                              style={{ color: "var(--color-danger)" }}
                              onClick={(event) => {
                                event.stopPropagation()
                                permanentlyDelete(est.id, est.name)
                              }}
                              title="完全に削除"
                              aria-label={`${est.name}を完全に削除`}
                            >
                              <TrashIcon />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors"
                              style={{ color: "var(--color-primary)" }}
                              onClick={(e) => {
                                e.stopPropagation()
                                onEdit(est.id)
                              }}
                              title="見積を編集"
                              aria-label={`${est.name}を編集`}
                            >
                              <PencilIcon />
                            </button>
                            <button
                              type="button"
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors"
                              style={{ color: "var(--color-danger)" }}
                              onClick={(e) => {
                                e.stopPropagation()
                                moveToTrash(est.id, est.name)
                              }}
                              title="ゴミ箱へ移動"
                              aria-label={`${est.name}をゴミ箱へ移動`}
                            >
                              <TrashIcon />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-14 text-center">
                      <div
                        className="text-sm font-medium"
                        style={{ color: "var(--color-text-secondary)" }}
                      >
                        {showTrash
                          ? "ゴミ箱は空です"
                          : "該当する見積がありません"}
                      </div>
                      {showTrash && (
                        <div
                          className="text-xs mt-1"
                          style={{ color: "var(--color-muted)" }}
                        >
                          削除した見積はここに表示されます
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  )
}

function PencilIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16v4Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="m13.5 6.5 4 4" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function BackIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m9 7-5 5 5 5M4 12h16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
