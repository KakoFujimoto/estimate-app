import { useState } from "react"

interface Props {
  onLogin: () => void
}

export default function LoginScreen({ onLogin }: Props) {
  const [email, setEmail] = useState("yamada@kensetsu.co.jp")
  const [password, setPassword] = useState("••••••••")
  const [loading, setLoading] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setTimeout(() => {
      setLoading(false)
      onLogin()
    }, 800)
  }

  return (
    <div
      className="min-h-screen flex"
      style={{ background: "var(--color-primary)" }}
    >
      {/* Left panel */}
      <div
        className="hidden lg:flex lg:w-1/2 flex-col justify-between p-16"
        style={{ background: "var(--color-primary)" }}
      >
        <div>
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded"
              style={{ background: "var(--color-accent)" }}
            />
            <span
              className="text-white font-semibold text-lg tracking-wide"
              style={{ fontFamily: "var(--font-sans)" }}
            >
              EstiPro
            </span>
          </div>
        </div>
        <div>
          <p
            className="text-4xl font-bold text-white leading-snug mb-6"
            style={{ fontFamily: "var(--font-jp)" }}
          >
            見積業務を、
            <br />
            もっとスマートに。
          </p>
          <p
            style={{
              color: "rgba(255,255,255,0.55)",
              fontSize: "0.9rem",
              lineHeight: "1.8",
            }}
          >
            クラウド見積管理システム
          </p>
        </div>
        <div />
      </div>

      {/* Right panel */}
      <div
        className="flex-1 flex items-center justify-center p-6"
        style={{ background: "var(--color-bg)" }}
      >
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2 mb-10">
            <div
              className="w-6 h-6 rounded"
              style={{ background: "var(--color-accent)" }}
            />
            <span
              className="font-semibold"
              style={{
                color: "var(--color-primary)",
                fontFamily: "var(--font-sans)",
              }}
            >
              EstiPro
            </span>
          </div>

          <h1
            className="text-2xl font-bold mb-1"
            style={{ color: "var(--color-text)", fontFamily: "var(--font-jp)" }}
          >
            ログイン
          </h1>
          <p
            className="text-sm mb-8"
            style={{ color: "var(--color-text-secondary)" }}
          >
            アカウント情報を入力してください
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div>
              <label
                className="block text-xs font-medium mb-2"
                style={{ color: "var(--color-text-secondary)" }}
              >
                メールアドレス
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-lg text-sm outline-none transition-all"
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
              />
            </div>
            <div>
              <label
                className="block text-xs font-medium mb-2"
                style={{ color: "var(--color-text-secondary)" }}
              >
                パスワード
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-lg text-sm outline-none transition-all"
                style={{
                  border: "1.5px solid var(--color-border)",
                  background: "var(--color-surface)",
                  color: "var(--color-text)",
                }}
                onFocus={(e) =>
                  (e.target.style.borderColor = "var(--color-primary)")
                }
                onBlur={(e) =>
                  (e.target.style.borderColor = "var(--color-border)")
                }
              />
              <div className="flex justify-end mt-2">
                <button
                  type="button"
                  className="text-xs"
                  style={{ color: "var(--color-accent)" }}
                >
                  パスワードをお忘れの方
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-lg text-sm font-semibold text-white transition-all mt-2"
              style={{
                background: loading
                  ? "var(--color-muted)"
                  : "var(--color-primary)",
                cursor: loading ? "wait" : "pointer",
              }}
            >
              {loading ? "ログイン中..." : "ログイン"}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
