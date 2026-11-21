export interface EstimateTemplate {
  id: number
  name: string
  isDefault: boolean
}

export interface EstimateDraft {
  title: string
  templateId: number | null
}
