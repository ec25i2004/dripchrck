import type {
  BlockedUser,
  ChatConversation,
  ChatConversationSummary,
  CommunityFeedResponse,
  CommunityPost,
  CreatorHighlights,
  DripCheckDetail,
  DripCheckListResponse,
  DripDuel,
  DripDuelListResponse,
  DripfluencerLeaderboard,
  FitRouletteAccessoryNote,
  FitRouletteGenerateResponse,
  FitRouletteReplaceResponse,
  HealthStatus,
  ImproveFitResponse,
  MonetizationOverview,
  NotificationItem,
  NotificationListResponse,
  PasswordResetResponse,
  PublicUserProfile,
  SavedOutfit,
  SavedOutfitListResponse,
  TokenResponse,
  UserMe,
  WardrobeGapResponse,
  WardrobeItem,
  WardrobeItemListResponse,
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

  improveDripCheck: (id: string, payload: { prompt: string; use_wardrobe: boolean }) =>
    request<ImproveFitResponse>(`/api/drip-checks/${id}/improve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listDripCheckImprovements: (id: string) =>
    request<ImproveFitResponse[]>(`/api/drip-checks/${id}/improvements`),

  // Phase 2: Wardrobe Management & Gap Analysis
  uploadWardrobeItem: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<WardrobeItem>("/api/wardrobe/items", {
      method: "POST",
      body: form,
    });
  },

  listWardrobeItems: (params?: { category?: string; aesthetic?: string; search?: string }) => {
    const search = new URLSearchParams();
    if (params?.category) search.set("category", params.category);
    if (params?.aesthetic) search.set("aesthetic", params.aesthetic);
    if (params?.search) search.set("search", params.search);
    const qs = search.toString();
    return request<WardrobeItemListResponse>(`/api/wardrobe/items${qs ? `?${qs}` : ""}`);
  },

  updateWardrobeItem: (
    itemId: string,
    payload: {
      name?: string;
      category_name?: string;
      main_colour?: string;
      secondary_colours?: string[];
      style?: string;
      formality?: string;
      aesthetic_tags?: string[];
    }
  ) =>
    request<WardrobeItem>(`/api/wardrobe/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteWardrobeItem: (itemId: string) =>
    request<{ message: string }>(`/api/wardrobe/items/${itemId}`, {
      method: "DELETE",
    }),

  getWardrobeGaps: () => request<WardrobeGapResponse>("/api/wardrobe/gaps"),

  // Phase 2: Fit Roulette
  generateFitRoulette: (payload: {
    occasion: string;
    aesthetic: string;
    count?: number;
    include_outerwear?: boolean;
  }) =>
    request<FitRouletteGenerateResponse>("/api/fit-roulette/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  replaceFitRouletteItem: (payload: {
    occasion: string;
    aesthetic: string;
    current_item_ids: string[];
    replace_item_id: string;
  }) =>
    request<FitRouletteReplaceResponse>("/api/fit-roulette/replace", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  saveFitRouletteOutfit: (payload: {
    title: string;
    occasion: string;
    aesthetic: string;
    wardrobe_item_ids: string[];
    estimated_drip_score?: number;
    explanation: string;
    accessory_recommendations: FitRouletteAccessoryNote[];
  }) =>
    request<SavedOutfit>("/api/fit-roulette/save", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listSavedOutfits: () => request<SavedOutfitListResponse>("/api/fit-roulette/saved"),

  deleteSavedOutfit: (id: string) =>
    request<{ message: string }>(`/api/fit-roulette/saved/${id}`, {
      method: "DELETE",
    }),

  sendFitToDripCheck: async (payload: {
    occasion: string;
    aesthetic: string;
    wardrobe_item_ids: string[];
    save_result?: boolean;
  }) => {
    const res = await request<{ analysis: DripCheckDetail }>(
      "/api/fit-roulette/send-to-drip-check",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
    return res.analysis;
  },

  // Phase 3: Community Feed, Voting & Moderation
  createCommunityPost: (payload: {
    file?: File | null;
    drip_check_id?: string | null;
    occasion: string;
    aesthetic: string;
    caption: string;
    show_drip_score: boolean;
  }) => {
    const form = new FormData();
    form.append("occasion", payload.occasion);
    form.append("aesthetic", payload.aesthetic);
    form.append("caption", payload.caption);
    form.append("show_drip_score", String(payload.show_drip_score));
    if (payload.drip_check_id) {
      form.append("drip_check_id", payload.drip_check_id);
    }
    if (payload.file) {
      form.append("file", payload.file);
    }
    return request<CommunityPost>("/api/community/posts", {
      method: "POST",
      body: form,
    });
  },

  listCommunityPosts: (params?: {
    occasion?: string;
    aesthetic?: string;
    saved_only?: boolean;
    username?: string;
    limit?: number;
    offset?: number;
  }) => {
    const search = new URLSearchParams();
    if (params?.occasion) search.set("occasion", params.occasion);
    if (params?.aesthetic) search.set("aesthetic", params.aesthetic);
    if (params?.saved_only) search.set("saved_only", "true");
    if (params?.username) search.set("username", params.username);
    if (params?.limit) search.set("limit", String(params.limit));
    if (params?.offset) search.set("offset", String(params.offset));
    const qs = search.toString();
    return request<CommunityFeedResponse>(`/api/community/posts${qs ? `?${qs}` : ""}`);
  },

  getCommunityPost: (postId: string) =>
    request<CommunityPost>(`/api/community/posts/${postId}`),

  deleteCommunityPost: (postId: string) =>
    request<{ message: string }>(`/api/community/posts/${postId}`, {
      method: "DELETE",
    }),

  toggleLikePost: (postId: string) =>
    request<CommunityPost>(`/api/community/posts/${postId}/like`, {
      method: "POST",
    }),

  toggleSavePost: (postId: string) =>
    request<CommunityPost>(`/api/community/posts/${postId}/save`, {
      method: "POST",
    }),

  voteOnPost: (
    postId: string,
    payload: { vote_type: "fire" | "needs_work"; reasons: string[] }
  ) =>
    request<CommunityPost>(`/api/community/posts/${postId}/vote`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  removeVoteOnPost: (postId: string) =>
    request<CommunityPost>(`/api/community/posts/${postId}/vote`, {
      method: "DELETE",
    }),

  reportPost: (postId: string, payload: { reason: string; details?: string }) =>
    request<{ message: string }>(`/api/community/posts/${postId}/report`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listBlockedUsers: () => request<BlockedUser[]>("/api/community/blocks"),

  blockUser: (username: string) =>
    request<{ message: string }>(`/api/community/users/${encodeURIComponent(username)}/block`, {
      method: "POST",
    }),

  unblockUser: (username: string) =>
    request<{ message: string }>(`/api/community/users/${encodeURIComponent(username)}/block`, {
      method: "DELETE",
    }),

  getPublicUserProfile: (username: string) =>
    request<PublicUserProfile>(`/api/community/users/${encodeURIComponent(username)}`),

  // Phase 4: Drip Duels & Dripfluencer Rankings
  createDuel: (payload: {
    title: string;
    occasion: string;
    aesthetic: string;
    duration_hours?: number | null;
    fit_a: File;
    fit_b: File;
  }) => {
    const form = new FormData();
    form.append("title", payload.title);
    form.append("occasion", payload.occasion);
    form.append("aesthetic", payload.aesthetic);
    if (payload.duration_hours) {
      form.append("duration_hours", String(payload.duration_hours));
    }
    form.append("fit_a", payload.fit_a);
    form.append("fit_b", payload.fit_b);
    return request<DripDuel>("/api/duels", {
      method: "POST",
      body: form,
    });
  },

  listDuels: (params?: { status?: string; occasion?: string; aesthetic?: string }) => {
    const search = new URLSearchParams();
    if (params?.status) search.set("status", params.status);
    if (params?.occasion) search.set("occasion", params.occasion);
    if (params?.aesthetic) search.set("aesthetic", params.aesthetic);
    const qs = search.toString();
    return request<DripDuelListResponse>(`/api/duels${qs ? `?${qs}` : ""}`);
  },

  voteDuel: (duelId: string, choice: "A" | "B") =>
    request<DripDuel>(`/api/duels/${duelId}/vote`, {
      method: "POST",
      body: JSON.stringify({ choice }),
    }),

  closeDuel: (duelId: string) =>
    request<DripDuel>(`/api/duels/${duelId}/close`, {
      method: "POST",
    }),

  deleteDuel: (duelId: string) =>
    request<{ message: string }>(`/api/duels/${duelId}`, {
      method: "DELETE",
    }),

  getDripfluencerLeaderboard: (params: {
    category: "weekly" | "all_time" | "aesthetic" | "rising";
    aesthetic?: string;
  }) => {
    const search = new URLSearchParams();
    search.set("category", params.category);
    if (params.aesthetic) search.set("aesthetic", params.aesthetic);
    return request<DripfluencerLeaderboard>(
      `/api/dripfluencer/leaderboards?${search.toString()}`
    );
  },

  getCreatorHighlights: (username: string) =>
    request<CreatorHighlights>(
      `/api/dripfluencer/creators/${encodeURIComponent(username)}`
    ),

  // Phase 5: AI Chat Assistant, Notifications & Monetization
  listChatConversations: () =>
    request<ChatConversationSummary[]>("/api/chat/conversations"),

  createChatConversation: (payload: {
    title?: string;
    occasion_context?: string | null;
    drip_check_id?: string | null;
  }) =>
    request<ChatConversation>("/api/chat/conversations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getChatConversation: (conversationId: string) =>
    request<ChatConversation>(`/api/chat/conversations/${conversationId}`),

  sendChatMessage: (conversationId: string, content: string) =>
    request<ChatConversation>(`/api/chat/conversations/${conversationId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),

  deleteChatConversation: (conversationId: string) =>
    request<{ message: string }>(`/api/chat/conversations/${conversationId}`, {
      method: "DELETE",
    }),

  listNotifications: () =>
    request<NotificationListResponse>("/api/notifications"),

  markNotificationRead: (id: string) =>
    request<NotificationItem>(`/api/notifications/${id}/read`, {
      method: "POST",
    }),

  markAllNotificationsRead: () =>
    request<{ message: string }>("/api/notifications/read-all", {
      method: "POST",
    }),

  getMonetizationOverview: () =>
    request<MonetizationOverview>("/api/monetization/overview"),
};
