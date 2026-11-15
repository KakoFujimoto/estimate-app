import { useState } from "react"
import type { EstimateTemplate } from "../types"

interface Props {
  onBack: () => void
  templates: EstimateTemplate[]
  onTemplatesChange: (templates: EstimateTemplate[]) => void
}

type Tab = "company" | "employees" | "templates"

const EMPLOYEES = [
  { id: 1, name: "山田 太郎", email: "yamada@kensetsu.co.jp", role: "admin" },
  { id: 2, name: "鈴木 花子", email: "suzuki@kensetsu.co.jp", role: "user" },
  { id: 3, name: "佐藤 健一", email: "sato@kensetsu.co.jp", role: "user" },
  { id: 4, name: "高橋 誠", email: "takahashi@kensetsu.co.jp", role: "user" },
]

const CURRENT_USER_ROLE: "admin" | "user" = "admin"
const CURRENT_USER_ID = 1

const TAB_LABELS: { key: Tab label: string }[] = [
  { key: "company", label: "自社情報" },
  { key: "employees", label: "社員情報" },
  { key: "templates", label: "テンプレート" },
]

const inputStyle = {
  border: "1.5px solid var(--color-border)",
  background: "var(--color-bg)",
  color: "var(--color-text)",
  fontFamily: "var(--font-jp)",
}

function LabeledInput({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string
  value: string
  onChange?: (v: string) => void
  placeholder?: string
  type?: string
}) {
  return (
    <div>
      <label
        className="block text-xs font-medium mb-1.5"
        style={{ color: "var(--color-text-secondary)" }}
      >
        {label}
      </label>
      <input
        type={type}
        value={value}
        readOnly={!onChange}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2.5 text-sm rounded-lg outline-none transition-all"
        style={inputStyle}
        onFocus={(e) =>
          onChange && (e.target.style.borderColor = "var(--color-primary)")
        }
        onBlur={(e) => (e.target.style.borderColor = "var(--color-border)")}
      />
    </div>
  )
}

function ImageSlot({ label, hint }: { label: string hint: string }) {
  return (
    <div>
      <label
        className="block text-xs font-medium mb-1.5"
        style={{ color: "var(--color-text-secondary)" }}
      >
        {label}
      </label>
      <div
        className="flex flex-col items-center justify-center rounded-lg cursor-pointer transition-colors"
        style={{
          border: "1.5px dashed var(--color-border)",
          background: "var(--color-bg)",
          height: 120,
          color: "var(--color-muted)",
        }}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          style={{ marginBottom: 8, opacity: 0.5 }}
        >
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
        <span className="text-xs">{hint}</span>
        <span className="text-xs mt-1" style={{ opacity: 0.5 }}>
          PNG / JPG / SVG
        </span>
      </div>
    </div>
  )
}

function TemplateMaster({
  templates,
  onChange,
}: {
  templates: EstimateTemplate[]
  onChange: (templates: EstimateTemplate[]) => void
}) {
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState("")

  const addTemplate = () => {
    const name = newName.trim()
    if (!name) return
    onChange([
      ...templates,
      {
        id: Date.now(),
        name,
        isDefault: templates.length === 0,
      },
    ])
    setNewName("")
    setAdding(false)
  }

  const removeTemplate = (id: number) => {
    const removedWasDefault = templates.some(
      (template) => template.id === id && template.isDefault,
    )
    const next = templates.filter((template) => template.id !== id)
    if (removedWasDefault && next.length > 0) {
      next[0] = { ...next[0], isDefault: true }
    }
    onChange(next)
  }

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
      }}
    >
      <div
        className="px-6 py-4 flex items-center justify-between"
        style={{ borderBottom: "1px solid var(--color-border)" }}
      >
        <div>
          <span
            className="text-sm font-semibold"
            style={{ color: "var(--color-text)" }}
          >
            テンプレート一覧
          </span>
          <span
            className="text-xs ml-3"
            style={{ color: "var(--color-muted)" }}
          >
            新規見積作成時に使用するテンプレートを管理します
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="text-xs px-3 py-1.5 rounded-lg text-white"
          style={{ background: "var(--color-primary)" }}
        >
          + 新規追加
        </button>
      </div>

      {adding && (
        <div
          className="px-6 py-3 flex items-center gap-3"
          style={{
            borderBottom: "1px solid var(--color-border)",
            background: "var(--color-accent-light)",
          }}
        >
          <input
            autoFocus
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") addTemplate()
              if (event.key === "Escape") setAdding(false)
            }}
            placeholder="テンプレート名を入力"
            className="flex-1 px-3 py-2 text-sm rounded-lg outline-none"
            style={inputStyle}
          />
          <button
            type="button"
            onClick={addTemplate}
            className="text-xs px-3 py-2 rounded-lg text-white"
            style={{ background: "var(--color-primary)" }}
          >
            追加
          </button>
          <button
            type="button"
            onClick={() => setAdding(false)}
            className="text-xs px-3 py-2 rounded-lg"
            style={{
              border: "1px solid var(--color-border)",
              color: "var(--color-text-secondary)",
            }}
          >
            キャンセル
          </button>
        </div>
      )}

      <table className="w-full text-sm">
        <thead>
          <tr style={{ background: "var(--color-bg)" }}>
            {["テンプレート名", "デフォルト", ""].map((label) => (
              <th
                key={label}
                className="px-4 py-3 text-left text-xs font-medium"
                style={{
                  color: "var(--color-muted)",
                  borderBottom: "1px solid var(--color-border)",
                }}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {templates.map((template, index) => (
            <tr
              key={template.id}
              style={{
                borderBottom:
                  index < templates.length - 1
                    ? "1px solid var(--color-border)"
                    : "none",
              }}
            >
              <td className="px-4 py-3">
                <input
                  value={template.name}
                  onChange={(event) =>
                    onChange(
                      templates.map((item) =>
                        item.id === template.id
                          ? { ...item, name: event.target.value }
                          : item,
                      ),
                    )
                  }
                  className="w-full max-w-sm px-3 py-2 text-sm rounded-lg outline-none"
                  style={inputStyle}
                />
              </td>
              <td className="px-4 py-3">
                <label
                  className="inline-flex items-center gap-2 text-xs cursor-pointer"
                  style={{ color: "var(--color-text-secondary)" }}
                >
                  <input
                    type="radio"
                    name="default-template"
                    checked={template.isDefault}
                    onChange={() =>
                      onChange(
                        templates.map((item) => ({
                          ...item,
                          isDefault: item.id === template.id,
                        })),
                      )
                    }
                    style={{ accentColor: "var(--color-primary)" }}
                  />
                  デフォルトにする
                </label>
              </td>
              <td className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => removeTemplate(template.id)}
                  className="text-xs px-2 py-1 rounded"
                  style={{
                    border: "1px solid var(--color-danger)",
                    color: "var(--color-danger)",
                  }}
                >
                  削除
                </button>
              </td>
            </tr>
          ))}
          {templates.length === 0 && (
            <tr>
              <td
                colSpan={3}
                className="px-4 py-12 text-center text-sm"
                style={{ color: "var(--color-muted)" }}
              >
                テンプレートがありません
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

export default function MasterScreen({
  onBack,
  templates,
  onTemplatesChange,
}: Props) {
  const [tab, setTab] = useState<Tab>("company")

  const [company, setCompany] = useState({
    name: "株式会社建設テック",
    zip: "150-0001",
    address: "東京都渋谷区神宮前1-1-1 ビル3F",
    invoiceNumber: "T1234567890123",
  })

  const canEditEmployee = (empId: number) =>
    CURRENT_USER_ROLE === "admin" || CURRENT_USER_ID === empId

  return (
    <div className="min-h-screen" style={{ background: "var(--color-bg)" }}>
      {/* Header */}
      <header
        style={{
          background: "var(--color-surface)",
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center gap-4">
          <button
            onClick={onBack}
            className="text-sm"
            style={{ color: "var(--color-text-secondary)" }}
          >
            ← ホーム
          </button>
          <div
            style={{ width: 1, height: 18, background: "var(--color-border)" }}
          />
          <h1
            className="font-semibold text-sm"
            style={{ color: "var(--color-text)" }}
          >
            マスタ管理
          </h1>
        </div>
      </header>

      {/* Tab bar */}
      <div
        style={{
          background: "var(--color-surface)",
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        <div className="max-w-5xl mx-auto px-6 flex">
          {TAB_LABELS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className="px-5 py-3.5 text-sm font-medium border-b-2 whitespace-nowrap"
              style={{
                borderColor:
                  tab === key ? "var(--color-primary)" : "transparent",
                color:
                  tab === key ? "var(--color-primary)" : "var(--color-muted)",
                background: "transparent",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {/* 自社情報 */}
        {tab === "company" && (
          <div className="max-w-2xl">
            <div
              className="rounded-xl p-6"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
              }}
            >
              <h2
                className="font-semibold text-sm mb-6"
                style={{ color: "var(--color-text)" }}
              >
                自社情報
              </h2>
              <div className="flex flex-col gap-5">
                <LabeledInput
                  label="名称"
                  value={company.name}
                  onChange={(v) => setCompany((c) => ({ ...c, name: v }))}
                />
                <div className="grid grid-cols-3 gap-4">
                  <LabeledInput
                    label="郵便番号"
                    value={company.zip}
                    onChange={(v) => setCompany((c) => ({ ...c, zip: v }))}
                    placeholder="000-0000"
                  />
                  <div className="col-span-2">
                    <LabeledInput
                      label="住所"
                      value={company.address}
                      onChange={(v) =>
                        setCompany((c) => ({ ...c, address: v }))
                      }
                    />
                  </div>
                </div>
                <LabeledInput
                  label="適格請求書発行事業者登録番号"
                  value={company.invoiceNumber}
                  onChange={(v) =>
                    setCompany((c) => ({ ...c, invoiceNumber: v }))
                  }
                  placeholder="T + 13桁の数字"
                />
                <div className="grid grid-cols-2 gap-4 mt-2">
                  <ImageSlot
                    label="印影イメージ"
                    hint="クリックしてアップロード"
                  />
                  <ImageSlot
                    label="ロゴイメージ"
                    hint="クリックしてアップロード"
                  />
                </div>
              </div>
              <div className="flex justify-end mt-8">
                <button
                  className="px-5 py-2.5 text-sm font-semibold rounded-lg text-white"
                  style={{ background: "var(--color-primary)" }}
                >
                  保存
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 社員情報 */}
        {tab === "employees" && (
          <div
            className="rounded-xl overflow-hidden"
            style={{
              background: "var(--color-surface)",
              border: "1px solid var(--color-border)",
            }}
          >
            <div
              className="px-6 py-4 flex items-center justify-between"
              style={{ borderBottom: "1px solid var(--color-border)" }}
            >
              <div>
                <span
                  className="text-sm font-semibold"
                  style={{ color: "var(--color-text)" }}
                >
                  社員情報
                </span>
                <span
                  className="text-xs ml-3"
                  style={{ color: "var(--color-muted)" }}
                >
                  編集は本人または管理者のみ可能です
                </span>
              </div>
              {CURRENT_USER_ROLE === "admin" && (
                <button
                  className="text-xs px-3 py-1.5 rounded-lg text-white"
                  style={{ background: "var(--color-primary)" }}
                >
                  + 新規登録
                </button>
              )}
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: "var(--color-bg)" }}>
                  {["氏名", "メールアドレス", "権限", ""].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-xs font-medium"
                      style={{
                        color: "var(--color-muted)",
                        borderBottom: "1px solid var(--color-border)",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {EMPLOYEES.map((emp, i) => (
                  <tr
                    key={emp.id}
                    style={{
                      borderBottom:
                        i < EMPLOYEES.length - 1
                          ? "1px solid var(--color-border)"
                          : "none",
                    }}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                          style={{ background: "var(--color-primary)" }}
                        >
                          {emp.name[0]}
                        </div>
                        <span
                          className="font-medium"
                          style={{ color: "var(--color-text)" }}
                        >
                          {emp.name}
                          {emp.id === CURRENT_USER_ID && (
                            <span
                              className="ml-2 text-xs px-1.5 py-0.5 rounded"
                              style={{
                                background:
                                  "var(--color-accent-light, #E8F5F1)",
                                color: "var(--color-accent)",
                              }}
                            >
                              あなた
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td
                      className="px-4 py-3"
                      style={{
                        color: "var(--color-text-secondary)",
                        fontFamily: "var(--font-mono)",
                        fontSize: "0.8rem",
                      }}
                    >
                      {emp.email}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="text-xs px-2 py-0.5 rounded-full font-medium"
                        style={
                          emp.role === "admin"
                            ? { background: "#EDE9FE", color: "#5B21B6" }
                            : {
                                background: "var(--color-bg)",
                                color: "var(--color-muted)",
                              }
                        }
                      >
                        {emp.role === "admin" ? "管理者" : "一般"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canEditEmployee(emp.id) && (
                        <button
                          type="button"
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors"
                          style={{ color: "var(--color-text-secondary)" }}
                          title={`${emp.name}を編集`}
                          aria-label={`${emp.name}を編集`}
                        >
                          <PencilIcon />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* テンプレート */}
        {tab === "templates" && (
          <TemplateMaster templates={templates} onChange={onTemplatesChange} />
        )}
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
