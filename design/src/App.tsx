import { useState } from "react"
import LoginScreen from "./screens/LoginScreen"
import HomeScreen from "./screens/HomeScreen"
import EstimateSetupScreen from "./screens/EstimateSetupScreen"
import NewEstimateScreen from "./screens/NewEstimateScreen"
import MasterScreen from "./screens/MasterScreen"
import type { EstimateDraft, EstimateTemplate } from "./types"

export type Screen = "login" | "home" | "estimate-setup" | "new-estimate" | "master"

const INITIAL_TEMPLATES: EstimateTemplate[] = [
  { id: 1, name: "標準工事見積", isDefault: true },
  { id: 2, name: "電気設備工事", isDefault: false },
  { id: 3, name: "給排水工事", isDefault: false },
]

export default function App() {
  const [screen, setScreen] = useState<Screen>("login")
  const [editingEstimateId, setEditingEstimateId] = useState<string | null>(
    null,
  )
  const [estimateDraft, setEstimateDraft] = useState<EstimateDraft | null>(null)
  const [templates, setTemplates] = useState(INITIAL_TEMPLATES)

  const navigate = (s: Screen, id?: string) => {
    setEditingEstimateId(id ?? null)
    if (s !== "new-estimate") setEstimateDraft(null)
    setScreen(s)
  }

  const startEstimate = (draft: EstimateDraft) => {
    setEstimateDraft(draft)
    setEditingEstimateId(null)
    setScreen("new-estimate")
  }

  const saveEstimateAsTemplate = (name: string) => {
    setTemplates((current) => [
      ...current,
      {
        id: Date.now(),
        name: name.trim() || "名称未設定のテンプレート",
        isDefault: false,
      },
    ])
  }

  if (screen === "login")
    return <LoginScreen onLogin={() => navigate("home")} />
  if (screen === "home")
    return (
      <HomeScreen
        onNewEstimate={() => navigate("estimate-setup")}
        onMaster={() => navigate("master")}
        onEdit={(id) => navigate("new-estimate", id)}
        onLogout={() => navigate("login")}
      />
    )
  if (screen === "estimate-setup")
    return (
      <EstimateSetupScreen
        templates={templates}
        onBack={() => navigate("home")}
        onContinue={startEstimate}
      />
    )
  if (screen === "new-estimate")
    return (
      <NewEstimateScreen
        estimateId={editingEstimateId}
        draft={estimateDraft}
        onSaveAsTemplate={saveEstimateAsTemplate}
        onBack={() => navigate("home")}
      />
    )
  if (screen === "master")
    return (
      <MasterScreen
        templates={templates}
        onTemplatesChange={setTemplates}
        onBack={() => navigate("home")}
      />
    )
  return null
}
