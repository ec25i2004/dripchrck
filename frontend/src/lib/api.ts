import type {
  DripCheckDetail,
  DripCheckListResponse,
  HealthStatus,
  PasswordResetResponse,
  TokenResponse,
  UserMe,
} from "./types";

const TOKEN_STORAGE_KEY = "dripcheck_access_token";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export function resolveMediaUrl(path: string | null | undefined): string {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("blob:")) {
    return path;
  }
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const payload = await res.json();
      if (typeof payload?.detail === "string") {
        detail = payload.detail;
      } else if (Array.isArray(payload?.detail) && payload.detail[0]?.msg) {
        detail = payload.detail[0].msg;
      }
    } catch {
      // ignore non-JSON errors
    }
    if (res.status === 401) {
      setStoredToken(null);
    }
    throw new ApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

export const api = {
  health: () => request<HealthStatus>("/api/health"),

  register: async (payload: {
    email: string;
    username: string;
    display_name?: string;
    password: string;
  }) => {
    const res = await request<TokenResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setStoredToken(res.access_token);
    return res;
  },

  login: async (payload: { identifier: string; password: string }) => {
    const res = await request<TokenResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setStoredToken(res.access_token);
    return res;
  },

  logout: async () => {
    try {
      await request<{ message: string }>("/api/auth/logout", { method: "POST" });
    } finally {
      setStoredToken(null);
    }
  },

  requestPasswordReset: (email: string) =>
    request<PasswordResetResponse>("/api/auth/password-reset/request", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  confirmPasswordReset: (token: string, new_password: string) =>
    request<{ message: string }>("/api/auth/password-reset/confirm", {
      method: "POST",
      body: JSON.stringify({ token, new_password }),
    }),

  getMe: () => request<UserMe>("/api/profile/me"),

  completeOnboarding: (payload: {
    preferred_aesthetics: string[];
    style_preferences: Record<string, unknown>;
    skip_optional: boolean;
  }) =>
    request<UserMe>("/api/profile/onboarding", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateProfile: (payload: {
    display_name?: string;
    bio?: string;
    is_private?: boolean;
    preferred_aesthetics?: string[];
    style_preferences?: Record<string, unknown>;
  }) =>
    request<UserMe>("/api/profile/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<UserMe>("/api/profile/me/avatar", {
      method: "POST",
      body: form,
    });
  },

  deleteAccount: async () => {
    const res = await request<{ message: string }>("/api/profile/me", {
      method: "DELETE",
    });
    setStoredToken(null);
    return res;
  },

  createDripCheck: async (payload: {
    file: File;
    occasion: string;
    aesthetic: string;
    save_result?: boolean;
  }) => {
    const form = new FormData();
    form.append("file", payload.file);
    form.append("occasion", payload.occasion);
    form.append("aesthetic", payload.aesthetic);
    form.append("save_result", String(payload.save_result ?? true));
    const res = await request<{ analysis: DripCheckDetail }>("/api/drip-checks", {
      method: "POST",
      body: form,
    });
    return res.analysis;
  },

  listDripChecks: (params?: { saved_only?: boolean; limit?: number; offset?: number }) => {
    const search = new URLSearchParams();
    if (params?.saved_only) search.set("saved_only", "true");
    if (params?.limit) search.set("limit", String(params.limit));
    if (params?.offset) search.set("offset", String(params.offset));
    const qs = search.toString();
    return request<DripCheckListResponse>(`/api/drip-checks${qs ? `?${qs}` : ""}`);
  },

  getDripCheck: (id: string) => request<DripCheckDetail>(`/api/drip-checks/${id}`),

  toggleSaveDripCheck: (id: string, is_saved: boolean) =>
    request<DripCheckDetail>(`/api/drip-checks/${id}/save`, {
      method: "PATCH",
      body: JSON.stringify({ is_saved }),
    }),

  deleteDripCheck: (id: string) =>
    request<{ message: string }>(`/api/drip-checks/${id}`, {
      method: "DELETE",
    }),
};
