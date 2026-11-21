import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { estimateApi, masterApi } from "../api/endpoints";
import { Screen } from "../components/Screen";
import { Alert, errMsg } from "../components/ui";
import type { EstimateListItemDto } from "../types";

type CreationMethod = "blank" | "template";

/** 新規見積の入口: タイトルと作成方法 (空 / テンプレート) を選んで明細編集へ */
export default function EstimateSetupPage() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<EstimateListItemDto[] | null>(null);
  const [defaultId, setDefaultId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [method, setMethod] = useState<CreationMethod>("blank");
  const [templateId, setTemplateId] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([estimateApi.templates(), masterApi.company()])
      .then(([list, company]) => {
        setTemplates(list);
        const preferred = company.defaultTemplateHeaderId;
        setDefaultId(preferred);
        const def = list.find((t) => t.id === preferred) ?? list[0];
        if (def) {
          setMethod("template");
          setTemplateId(def.id);
        }
      })
      .catch((e) => {
        setError(errMsg(e));
        setTemplates([]);
      });
  }, []);

  const list = templates ?? [];
  const canContinue = title.trim() !== "" && (method === "blank" || templateId !== null);
  const label = (t: EstimateListItemDto) =>
    `${t.title || t.estimateName || "(無題)"}${t.id === defaultId ? "（デフォルト）" : ""}`;

  const cardCls = (active: boolean) =>
    `cursor-pointer rounded-xl border-[1.5px] p-4 ${
      active ? "border-primary bg-accent-light" : "border-border bg-surface"
    }`;

  return (
    <Screen title="新規見積作成" maxWidth="max-w-3xl">
      <div className="py-4">
        <div className="mb-8">
          <p className="mb-2 text-xs font-semibold tracking-widest text-accent">NEW ESTIMATE</p>
          <h2 className="text-2xl font-bold text-text">見積の作成方法を選択</h2>
          <p className="mt-2 text-sm text-text-secondary">
            見積タイトルと作成方法を設定して、明細の編集を開始します。
          </p>
        </div>

        {error && <Alert>{error}</Alert>}

        <div className="rounded-xl border border-border bg-surface p-6">
          <div className="mb-7">
            <label className="mb-1.5 block text-xs font-medium text-text-secondary">見積タイトル</label>
            <input
              autoFocus
              value={title}
              maxLength={50}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例：渋谷区マンション改修工事 電気設備見積"
              className="ui-input"
            />
          </div>

          <fieldset>
            <legend className="mb-3 text-xs font-medium text-text-secondary">作成方法</legend>
            <div className="grid grid-cols-2 gap-4">
              <label className={cardCls(method === "blank")}>
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="creation-method"
                    checked={method === "blank"}
                    onChange={() => setMethod("blank")}
                    className="accent-primary"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-text">空の見積を作成</span>
                    <span className="mt-1 block text-xs text-muted">明細がない状態から作成します</span>
                  </div>
                </div>
              </label>

              <label className={cardCls(method === "template")}>
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="creation-method"
                    checked={method === "template"}
                    disabled={list.length === 0}
                    onChange={() => setMethod("template")}
                    className="accent-primary"
                  />
                  <div className="flex-1">
                    <span className="block text-sm font-semibold text-text">テンプレートを使用</span>
                    {list.length === 0 && templates !== null && (
                      <span className="mt-1 block text-xs text-muted">
                        テンプレートがありません (マスタ管理で追加できます)
                      </span>
                    )}
                    <select
                      value={templateId ?? ""}
                      disabled={method !== "template" || list.length === 0}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setTemplateId(Number(e.target.value))}
                      className="ui-input ui-input-sm mt-3 disabled:opacity-50"
                    >
                      {list.map((t) => (
                        <option key={t.id} value={t.id}>
                          {label(t)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </label>
            </div>
          </fieldset>

          <div className="mt-8 flex items-center justify-end gap-3 border-t border-border pt-6">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="rounded-lg border border-border px-4 py-2.5 text-sm text-text-secondary"
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={!canContinue}
              onClick={() =>
                navigate("/estimates/new", {
                  state: { title: title.trim(), templateId: method === "template" ? templateId : null },
                })
              }
              className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              見積を作成
            </button>
          </div>
        </div>
      </div>
    </Screen>
  );
}
