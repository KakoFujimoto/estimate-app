const TOKEN_KEY = "estipro.token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;
export function setUnauthorizedHandler(h: UnauthorizedHandler | null) {
  onUnauthorized = h;
}

async function toError(res: Response): Promise<ApiError> {
  let message = `エラーが発生しました (${res.status})`;
  try {
    const body = await res.json();
    if (typeof body?.message === "string") {
      message = body.message;
    } else if (body?.errors && typeof body.errors === "object") {
      // ASP.NET ValidationProblemDetails
      const first = Object.values(body.errors as Record<string, string[]>).flat()[0];
      if (first) message = first;
    } else if (typeof body?.title === "string") {
      message = body.title;
    }
  } catch {
    /* no body */
  }
  return new ApiError(res.status, message);
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = tokenStore.get();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "サーバーに接続できません");
  }

  if (res.status === 401 && auth) {
    tokenStore.clear();
    onUnauthorized?.();
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** 認証ヘッダ付きでバイナリを取得し、ブラウザのファイルダウンロードを開始する */
export async function downloadFile(path: string, fallbackFileName: string): Promise<void> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: "GET", headers });
  } catch {
    throw new ApiError(0, "サーバーに接続できません");
  }

  if (res.status === 401) {
    tokenStore.clear();
    onUnauthorized?.();
  }
  if (!res.ok) throw await toError(res);

  const cd = res.headers.get("Content-Disposition") ?? "";
  let fileName = fallbackFileName;
  const utf8Match = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      fileName = decodeURIComponent(utf8Match[1].trim());
    } catch {
      /* fallback */
    }
  } else {
    const plainMatch = cd.match(/filename="?([^";]+)"?/i);
    if (plainMatch?.[1]) fileName = plainMatch[1].trim();
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** 認証ヘッダ付きでバイナリ (PDF など) を Blob として取得する */
export async function fetchBlob(path: string): Promise<Blob> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: "GET", headers });
  } catch {
    throw new ApiError(0, "サーバーに接続できません");
  }

  if (res.status === 401) {
    tokenStore.clear();
    onUnauthorized?.();
  }
  if (!res.ok) throw await toError(res);
  return await res.blob();
}

/** 認証ヘッダ付きで multipart/form-data を送信し JSON を取得する */
export async function apiForm<T>(path: string, formData: FormData): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: "POST", headers, body: formData });
  } catch {
    throw new ApiError(0, "サーバーに接続できません");
  }

  if (res.status === 401) {
    tokenStore.clear();
    onUnauthorized?.();
  }
  if (!res.ok) throw await toError(res);
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
