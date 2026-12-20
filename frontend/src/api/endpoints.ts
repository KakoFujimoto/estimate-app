import { api, apiForm, downloadFile, fetchBlob } from "./client";
import type {
  AuthUserDto,
  CompanyDto,
  EstimateCopyRequest,
  EstimateDetailDto,
  EstimateListItemDto,
  EstimateWriteDto,
  ImportExcelResultDto,
  ConstructionSiteDto,
  ConstructionTypeDto,
  LoginRequest,
  LoginResponse,
  UnitDto,
  UserDto,
  UserWriteDto,
} from "../types";

export const authApi = {
  login: (req: LoginRequest) =>
    api<LoginResponse>("/auth/login", { method: "POST", body: req, auth: false }),
  me: () => api<AuthUserDto>("/auth/me"),
};

function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const estimateApi = {
  list: (
    opts: {
      recent?: number;
      q?: string;
      personInChargeId?: number;
      updatedFrom?: string;
      updatedTo?: string;
      minTotal?: number;
      maxTotal?: number;
      maxGrossProfitRate?: number;
      sortBy?: "updatedAt" | "total" | "grossProfitRate" | "estimateNumber";
      sortDir?: "asc" | "desc";
    } = {},
  ) => api<EstimateListItemDto[]>(`/estimates${qs(opts)}`),
  templates: (q?: string) => api<EstimateListItemDto[]>(`/estimates/templates${qs({ q })}`),
  get: (id: number) => api<EstimateDetailDto>(`/estimates/${id}`),
  create: (dto: EstimateWriteDto) =>
    api<EstimateDetailDto>("/estimates", { method: "POST", body: dto }),
  update: (id: number, dto: EstimateWriteDto) =>
    api<EstimateDetailDto>(`/estimates/${id}`, { method: "PUT", body: dto }),
  remove: (id: number) => api<void>(`/estimates/${id}`, { method: "DELETE" }),
  copy: (id: number, req: EstimateCopyRequest) =>
    api<EstimateDetailDto>(`/estimates/${id}/copy`, { method: "POST", body: req }),
  downloadExcel: (id: number, fallbackName = `御見積書_${id}.xlsx`) =>
    downloadFile(`/estimates/${id}/excel`, fallbackName),
  fetchPdfBlob: (id: number) => fetchBlob(`/estimates/${id}/pdf`),
  downloadImportTemplate: () =>
    downloadFile("/estimates/import-template", "見積インポート用テンプレート.xlsx"),
  importExcel: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiForm<ImportExcelResultDto>("/estimates/import-excel", fd);
  },

  // ゴミ箱 (削除テーブル)
  trash: (opts: { q?: string; template?: boolean } = {}) =>
    api<EstimateListItemDto[]>(`/estimates/trash${qs(opts)}`),
  restore: (id: number) =>
    api<EstimateDetailDto>(`/estimates/trash/${id}/restore`, { method: "POST" }),
  purge: (id: number) => api<void>(`/estimates/trash/${id}`, { method: "DELETE" }),
};

export const masterApi = {
  company: () => api<CompanyDto>("/masters/company"),
  updateCompany: (dto: CompanyDto) =>
    api<CompanyDto>("/masters/company", { method: "PUT", body: dto }),

  units: () => api<UnitDto[]>("/masters/units"),
  createUnit: (dto: Partial<UnitDto>) =>
    api<UnitDto>("/masters/units", { method: "POST", body: dto }),
  updateUnit: (id: number, dto: Partial<UnitDto>) =>
    api<UnitDto>(`/masters/units/${id}`, { method: "PUT", body: dto }),
  deleteUnit: (id: number) => api<void>(`/masters/units/${id}`, { method: "DELETE" }),
  reorderUnits: (ids: number[]) => api<void>("/masters/units/order", { method: "PUT", body: { ids } }),

  constructionTypes: () => api<ConstructionTypeDto[]>("/masters/construction-types"),
  createConstructionType: (dto: Partial<ConstructionTypeDto>) =>
    api<ConstructionTypeDto>("/masters/construction-types", { method: "POST", body: dto }),
  updateConstructionType: (id: number, dto: Partial<ConstructionTypeDto>) =>
    api<ConstructionTypeDto>(`/masters/construction-types/${id}`, { method: "PUT", body: dto }),
  deleteConstructionType: (id: number) =>
    api<void>(`/masters/construction-types/${id}`, { method: "DELETE" }),
  reorderConstructionTypes: (ids: number[]) =>
    api<void>("/masters/construction-types/order", { method: "PUT", body: { ids } }),

  constructionSites: () => api<ConstructionSiteDto[]>("/masters/construction-sites"),
  createConstructionSite: (dto: Partial<ConstructionSiteDto>) =>
    api<ConstructionSiteDto>("/masters/construction-sites", { method: "POST", body: dto }),
  updateConstructionSite: (id: number, dto: Partial<ConstructionSiteDto>) =>
    api<ConstructionSiteDto>(`/masters/construction-sites/${id}`, { method: "PUT", body: dto }),
  deleteConstructionSite: (id: number) =>
    api<void>(`/masters/construction-sites/${id}`, { method: "DELETE" }),
  reorderConstructionSites: (ids: number[]) =>
    api<void>("/masters/construction-sites/order", { method: "PUT", body: { ids } }),

  users: () => api<UserDto[]>("/masters/users"),
  createUser: (dto: UserWriteDto) =>
    api<UserDto>("/masters/users", { method: "POST", body: dto }),
  updateUser: (id: number, dto: UserWriteDto) =>
    api<UserDto>(`/masters/users/${id}`, { method: "PUT", body: dto }),
  deleteUser: (id: number) => api<void>(`/masters/users/${id}`, { method: "DELETE" }),
};
