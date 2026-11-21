// DTOs mirror backend/Contracts/*.cs (System.Text.Json camelCase).
// DateOnly => "yyyy-MM-dd", DateTime => ISO string.

export interface MessageResponse {
  message: string;
}

// ---- Common / Auth ---------------------------------------------------------
export interface LoginRequest {
  loginId: string;
  password: string;
  companyId?: number | null;
}

export interface AuthUserDto {
  id: number;
  companiesId: number;
  companyName: string | null;
  loginId: string;
  name: string;
  phoneNumber: string | null;
  isAdministrator: boolean;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUserDto;
}

// ---- Masters ---------------------------------------------------------------
export interface CompanyDto {
  id: number;
  name: string | null;
  address: string | null;
  tel: string | null;
  fax: string | null;
  invoiceNumber: string | null;
  sealUrl: string | null;
  logoUrl: string | null;
  postalCode: string | null;
  /** デフォルトテンプレートの estimation_headers.id */
  defaultTemplateHeaderId: number | null;
}

export interface UnitDto {
  id: number;
  name: string | null;
}

export interface ConstructionTypeDto {
  id: number;
  name: string | null;
}

export interface ConstructionSiteDto {
  id: number;
  name: string | null;
}

export interface UserDto {
  id: number;
  companiesId: number;
  loginId: string;
  name: string;
  phoneNumber: string | null;
  isAdministrator: boolean;
}

export interface UserWriteDto {
  loginId: string;
  password?: string | null;
  name: string;
  phoneNumber: string | null;
  isAdministrator: boolean;
}

// ---- Estimates -------------------------------------------------------------
export interface EstimateListItemDto {
  id: number;
  title: string | null;
  estimateNumber: string | null;
  estimateName: string | null;
  addressName: string | null;
  personInChargeId: number | null;
  personInChargeName: string | null;
  issueDate: string | null;
  isTemplate: boolean;
  updatedAt: string | null;
  /** ゴミ箱の一覧のみ */
  deletedAt?: string | null;
  subtotal: number;
  taxAmount: number;
  total: number;
  grossProfitRate: number;
}

export interface EstimateLineDto {
  id: number;
  itemId: number | null;
  parentId: number | null;
  sortOrder: number;
  name: string | null;
  constructionType: string | null;
  constructionSite: string | null;
  summary: string | null;
  memo1: string | null;
  memo2: string | null;
  amount: number | null;
  unitId: number;
  unitName: string | null;
  basicUnitPrice: number | null;
  estimatedUnitPrice: number | null;
  plannedGrossProfitRate: number | null;
  isStatutoryWelfareExpenses: boolean;
  isTaxExempt: boolean;
  taxRate: number;
  costAmount: number;
  estimatedAmount: number;
}

export interface BreakdownSummaryDto {
  breakdownId: number;
  name: string | null;
  amount: number;
}

export interface EstimateDetailDto {
  id: number;
  companiesId: number;
  title: string | null;
  addressName: string | null;
  personInChargeId: number | null;
  personInChargeName: string | null;
  constructionStartDate: string | null;
  constructionEndDate: string | null;
  estimateNumber: string | null;
  estimateName: string | null;
  estimateAddress: string | null;
  issueDate: string | null;
  dateOfExpiry: string | null;
  isTemplate: boolean;
  remarks: string | null;
  companyAddress: string | null;
  companySealUrl: string | null;
  companyLogoUrl: string | null;
  companyInvoiceNumber: string | null;
  companyPostalCode: string | null;
  contingencyCostRate: number | null;
  createdAt: string | null;
  createdBy: number | null;
  updatedAt: string | null;
  updatedBy: number | null;
  costTotal: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  statutoryWelfareExpenses: number;
  grossProfitRate: number;
  breakdownSummary: BreakdownSummaryDto[];
  items: EstimateLineDto[];
}

export interface EstimateLineInputDto {
  id?: number | null;
  clientKey?: number | null;
  parentClientKey?: number | null;
  parentId?: number | null;
  name: string | null;
  constructionType: string | null;
  constructionSite: string | null;
  summary: string | null;
  memo1: string | null;
  memo2: string | null;
  amount: number | null;
  unitId: number | null;
  basicUnitPrice: number | null;
  estimatedUnitPrice: number | null;
  plannedGrossProfitRate: number | null;
  isStatutoryWelfareExpenses: boolean;
  isTaxExempt: boolean;
  taxRate: number;
  sortOrder?: number | null;
}

export interface EstimateWriteDto {
  title: string | null;
  addressName: string | null;
  personInChargeId: number | null;
  constructionStartDate: string | null;
  constructionEndDate: string | null;
  estimateNumber: string | null;
  estimateName: string | null;
  estimateAddress: string | null;
  issueDate: string | null;
  dateOfExpiry: string | null;
  isTemplate: boolean;
  remarks: string | null;
  companyAddress: string | null;
  companySealUrl: string | null;
  companyLogoUrl: string | null;
  companyInvoiceNumber: string | null;
  companyPostalCode: string | null;
  contingencyCostRate: number | null;
  items: EstimateLineInputDto[];
}

export interface EstimateCopyRequest {
  asTemplate: boolean;
}

// ---- Parent estimate bindings ---------------------------------------------
export interface BindingChildDto {
  id: number;
  childHeaderId: number;
  sortOrder: number;
  title: string | null;
  estimateNumber: string | null;
  estimateName: string | null;
  subtotal: number;
  taxAmount: number;
  total: number;
}

export interface BindingListItemDto {
  id: number;
  title: string;
  bindingNumber: string | null;
  parentHeaderId: number;
  parentHeaderTitle: string | null;
  issueDate: string | null;
  dateOfExpiry: string | null;
  childCount: number;
  updatedAt: string | null;
  subtotal: number;
  taxAmount: number;
  total: number;
}

export interface BindingDetailDto extends BindingListItemDto {
  companiesId: number;
  remarks: string | null;
  createdAt: string | null;
  createdBy: number | null;
  updatedBy: number | null;
  children: BindingChildDto[];
}

export interface BindingChildInputDto {
  childHeaderId: number | null;
  sortOrder?: number | null;
}

export interface BindingWriteDto {
  title: string;
  bindingNumber: string | null;
  parentHeaderId: number | null;
  issueDate: string | null;
  dateOfExpiry: string | null;
  remarks: string | null;
  children: BindingChildInputDto[];
}
