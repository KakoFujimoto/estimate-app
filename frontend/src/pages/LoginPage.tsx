import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Logo } from "../components/Screen";
import { Alert, errMsg } from "../components/ui";

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loginId, setLoginId] = useState("admin");
  const [password, setPassword] = useState("password");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? "/";
  if (user) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(loginId, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-primary">
      {/* Left panel */}
      <div className="hidden flex-col justify-between bg-primary p-16 lg:flex lg:w-1/2">
        <Logo size="lg" onDark />
        <div>
          <p className="mb-6 text-4xl font-bold leading-snug text-white">
            見積業務を、
            <br />
            もっとスマートに。
          </p>
          <p className="text-[0.9rem] leading-[1.8] text-white/55">クラウド見積管理システム</p>
        </div>
        <div />
      </div>

      {/* Right panel */}
      <div className="flex flex-1 items-center justify-center bg-bg p-6">
        <div className="w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>

          <h1 className="mb-1 text-2xl font-bold text-text">ログイン</h1>
          <p className="mb-8 text-sm text-text-secondary">アカウント情報を入力してください</p>

          {error && <Alert>{error}</Alert>}

          <form onSubmit={submit} className="flex flex-col gap-5">
            <div>
              <label className="mb-2 block text-xs font-medium text-text-secondary">ログインID</label>
              <input
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                autoComplete="username"
                autoFocus
                className="ui-input px-4 py-3"
              />
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-text-secondary">パスワード</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="ui-input px-4 py-3"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !loginId || !password}
              className={`mt-2 w-full rounded-lg py-3 text-sm font-semibold text-white transition-all disabled:opacity-60 ${
                busy ? "cursor-wait bg-muted" : "bg-primary"
              }`}
            >
              {busy ? "ログイン中..." : "ログイン"}
            </button>
          </form>
          <p className="mt-6 text-center text-xs text-muted">初期ユーザー: admin / password</p>
        </div>
      </div>
    </div>
  );
}
