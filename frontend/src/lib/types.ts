export interface UserProfile {
  display_name: string;
  bio: string;
  avatar_url: string | null;
  is_private: boolean;
  preferred_aesthetics: string[];
  style_preferences: Record<string, unknown>;
}

export interface UserMe {
  id: string;
  email: string;
  username: string;
  onboarding_completed: boolean;
  subscription_tier: string;
  created_at: string;
  profile: UserProfile;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  onboarding_completed: boolean;
}

export interface PasswordResetResponse {
  message: string;
  dev_reset_token?: string | null;
}

export interface DetectedClothingItem {
  category: string;
  colour: string;
  fit: string;
  notes: string;
}

export interface AccessorySuggestion {
  category: string;
  suggestion: string;
  why: string;
}

export interface GroomingSuggestion {
  area: string;
  suggestion: string;
  why: string;
}

export interface DripScoreBreakdown {
  colour_harmony: number;
  occasion_match: number;
  aesthetic_match: number;
  fit_proportions: number;
  accessories: number;
}

export interface DripCheckSummary {
  id: string;
  image_url: string;
  occasion: string;
  aesthetic: string;
  analysis_mode: "openai_vision" | "demo_heuristic" | string;
  overall_score: number;
  potential_improved_score: number;
  is_saved: boolean;
  created_at: string;
}

export interface DripCheckDetail {
  id: string;
  user_id: string;
  image_url: string;
  image_width: number | null;
  image_height: number | null;
  occasion: string;
  aesthetic: string;
  analysis_mode: "openai_vision" | "demo_heuristic" | string;
  model_name: string;
  overall_score: number;
  potential_improved_score: number;
  breakdown: DripScoreBreakdown;
  detected_items: DetectedClothingItem[];
  whats_working: string[];
  needs_work: string[];
  quick_fixes: string[];
  accessory_suggestions: AccessorySuggestion[];
  grooming_suggestions: GroomingSuggestion[];
  outfit_explanation: string;
  uncertainty_notice: string | null;
  is_saved: boolean;
  created_at: string;
}

export interface DripCheckListResponse {
  items: DripCheckSummary[];
  total: number;
}

export interface HealthStatus {
  status: string;
  app: string;
  environment: string;
  database: string;
  ai_mode: "openai_vision" | "demo_heuristic" | string;
  phase: string;
}
