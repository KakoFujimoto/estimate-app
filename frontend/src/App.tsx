import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { ReactElement } from "react";
import { useAuth } from "./auth/AuthContext";
import { Spinner } from "./components/ui";
import LoginPage from "./pages/LoginPage";
import HomePage from "./pages/HomePage";
import EstimateSetupPage from "./pages/EstimateSetupPage";
import NewEstimatePage from "./pages/NewEstimatePage";
import EstimateGridPrototypePage from "./pages/EstimateGridPrototypePage";
import LayoutPrototypePage from "./pages/LayoutPrototypePage";
import MasterPage from "./pages/MasterPage";

function RequireAuth({ children }: { children: ReactElement }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

/** Figma 同様、各画面が独自ヘッダを持つ (共通ナビのレイアウトは無し) */
const guarded = (page: ReactElement) => <RequireAuth>{page}</RequireAuth>;

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route index element={guarded(<HomePage />)} />
      <Route path="estimate-setup" element={guarded(<EstimateSetupPage />)} />
      <Route path="estimates/new" element={guarded(<NewEstimatePage />)} />
      <Route path="estimates/prototype" element={guarded(<EstimateGridPrototypePage />)} />
      <Route path="layout-prototype" element={guarded(<LayoutPrototypePage />)} />
      <Route path="estimates/:id" element={guarded(<NewEstimatePage />)} />
      <Route path="masters" element={guarded(<MasterPage />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
