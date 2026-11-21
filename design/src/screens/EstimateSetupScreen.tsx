import { useState } from 'react'
import type { EstimateDraft, EstimateTemplate } from '../types'

interface Props {
  templates: EstimateTemplate[]
  onBack: () => void
  onContinue: (draft: EstimateDraft) => void
}

type CreationMethod = 'blank' | 'template'

export default function EstimateSetupScreen({ templates, onBack, onContinue }: Props) {
  const defaultTemplate = templates.find(template => template.isDefault) ?? templates[0]
  const [title, setTitle] = useState('')
  const [method, setMethod] = useState<CreationMethod>(defaultTemplate ? 'template' : 'blank')
  const [templateId, setTemplateId] = useState<number | null>(defaultTemplate?.id ?? null)

  const canContinue = title.trim() && (method === 'blank' || templateId !== null)

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--color-bg)' }}>
      <header style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)' }}>
        <div className="max-w-3xl mx-auto px-6 h-14 flex items-center gap-4">
          <button onClick={onBack} className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            ← ホーム
          </button>
          <div style={{ width: 1, height: 18, background: 'var(--color-border)' }} />
          <h1 className="font-semibold text-sm" style={{ color: 'var(--color-text)' }}>新規見積作成</h1>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-12">
        <div className="mb-8">
          <p className="text-xs font-semibold tracking-widest mb-2" style={{ color: 'var(--color-accent)' }}>NEW ESTIMATE</p>
          <h2 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>見積の作成方法を選択</h2>
          <p className="text-sm mt-2" style={{ color: 'var(--color-text-secondary)' }}>
            見積タイトルと作成方法を設定して、明細の編集を開始します。
          </p>
        </div>

        <div className="rounded-xl p-6" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          <div className="mb-7">
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--color-text-secondary)' }}>
              見積タイトル
            </label>
            <input
              autoFocus
              value={title}
              onChange={event => setTitle(event.target.value)}
              placeholder="例：渋谷区マンション改修工事 電気設備見積"
              className="w-full px-3 py-2.5 text-sm rounded-lg outline-none"
              style={{
                border: '1.5px solid var(--color-border)',
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                fontFamily: 'var(--font-jp)',
              }}
            />
          </div>

          <fieldset>
            <legend className="text-xs font-medium mb-3" style={{ color: 'var(--color-text-secondary)' }}>作成方法</legend>
            <div className="grid grid-cols-2 gap-4">
              <label
                className="rounded-xl p-4 cursor-pointer"
                style={{
                  border: `1.5px solid ${method === 'blank' ? 'var(--color-primary)' : 'var(--color-border)'}`,
                  background: method === 'blank' ? 'var(--color-accent-light)' : 'var(--color-surface)',
                }}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="creation-method"
                    checked={method === 'blank'}
                    onChange={() => setMethod('blank')}
                    style={{ accentColor: 'var(--color-primary)' }}
                  />
                  <div>
                    <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>空の見積を作成</span>
                    <span className="block text-xs mt-1" style={{ color: 'var(--color-muted)' }}>明細がない状態から作成します</span>
                  </div>
                </div>
              </label>

              <label
                className="rounded-xl p-4 cursor-pointer"
                style={{
                  border: `1.5px solid ${method === 'template' ? 'var(--color-primary)' : 'var(--color-border)'}`,
                  background: method === 'template' ? 'var(--color-accent-light)' : 'var(--color-surface)',
                }}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="creation-method"
                    checked={method === 'template'}
                    disabled={templates.length === 0}
                    onChange={() => setMethod('template')}
                    style={{ accentColor: 'var(--color-primary)' }}
                  />
                  <div className="flex-1">
                    <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>テンプレートを使用</span>
                    <select
                      value={templateId ?? ''}
                      disabled={method !== 'template' || templates.length === 0}
                      onClick={event => event.stopPropagation()}
                      onChange={event => setTemplateId(Number(event.target.value))}
                      className="w-full mt-3 px-3 py-2 text-xs rounded-lg outline-none disabled:opacity-50"
                      style={{
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-surface)',
                        color: 'var(--color-text)',
                        fontFamily: 'var(--font-jp)',
                      }}
                    >
                      {templates.map(template => (
                        <option key={template.id} value={template.id}>
                          {template.name}{template.isDefault ? '（デフォルト）' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </label>
            </div>
          </fieldset>

          <div className="flex items-center justify-end gap-3 mt-8 pt-6" style={{ borderTop: '1px solid var(--color-border)' }}>
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 text-sm rounded-lg"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)' }}
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={!canContinue}
              onClick={() => onContinue({ title: title.trim(), templateId: method === 'template' ? templateId : null })}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg text-white disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'var(--color-primary)' }}
            >
              見積を作成
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
