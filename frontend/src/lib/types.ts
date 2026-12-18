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

export interface WardrobeItem {
  id: string;
  user_id: string;
  category_name: string;
  name: string;
  image_url: string;
  main_colour: string;
  secondary_colours: string[];
  style: string;
  formality: string;
  aesthetic_tags: string[];
  ai_tagged: boolean;
  analysis_mode: string;
  created_at: string;
  updated_at: string;
}

export interface WardrobeItemListResponse {
  items: WardrobeItem[];
  total: number;
}

export interface CategoryGapSummary {
  category_name: string;
  count: number;
  status: "healthy" | "low_variety" | "missing" | string;
}

export interface SuggestedAddition {
  item_name: string;
  category_name: string;
  colour: string;
  unlocks_combinations_estimate: number;
  reason: string;
}

export interface WardrobeGapResponse {
  total_items: number;
  estimated_completeness_pct: number;
  completeness_disclaimer: string;
  potential_combinations_count: number;
  category_breakdown: CategoryGapSummary[];
  low_variety_categories: string[];
  suggested_additions: SuggestedAddition[];
}

export interface FitRouletteAccessoryNote {
  source: "owned_wardrobe" | "optional_suggestion" | string;
  name: string;
  why: string;
}

export interface FitRouletteCombo {
  combo_id: string;
  title: string;
  occasion: string;
  aesthetic: string;
  items: WardrobeItem[];
  drip_score: number;
  breakdown: DripScoreBreakdown;
  explanation: string;
  accessory_recommendations: FitRouletteAccessoryNote[];
  missing_categories: string[];
  optional_shopping_suggestions: string[];
}

export interface FitRouletteGenerateResponse {
  combinations: FitRouletteCombo[];
  wardrobe_count: number;
}

export interface FitRouletteReplaceResponse {
  replacement_candidates: WardrobeItem[];
  updated_combo: FitRouletteCombo | null;
}

export interface SavedOutfit {
  id: string;
  title: string;
  occasion: string;
  aesthetic: string;
  items: WardrobeItem[];
  estimated_drip_score: number | null;
  explanation: string;
  accessory_recommendations: FitRouletteAccessoryNote[];
  drip_check_id: string | null;
  created_at: string;
}

export interface SavedOutfitListResponse {
  items: SavedOutfit[];
  total: number;
}

export interface ImproveFitAlternative {
  title: string;
  changes: string[];
  explanation: string;
  uses_owned_wardrobe: boolean;
  owned_item_ids: string[];
}

export interface ImproveFitResponse {
  id: string;
  drip_check_id: string;
  prompt: string;
  analysis_mode: string;
  summary: string;
  recommended_changes: string[];
  alternative_combinations: ImproveFitAlternative[];
  wardrobe_items_used: WardrobeItem[];
  optional_additions: string[];
  estimated_new_score: number;
  created_at: string;
}

export interface CommunityAuthorSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface CommunityPost {
  id: string;
  author: CommunityAuthorSummary;
  image_url: string;
  caption: string;
  occasion: string;
  aesthetic: string;
  show_drip_score: boolean;
  drip_score: number | null;
  drip_check_id: string | null;
  likes_count: number;
  saves_count: number;
  fire_count: number;
  needs_work_count: number;
  needs_work_reasons_breakdown: Record<string, number>;
  viewer_has_liked: boolean;
  viewer_has_saved: boolean;
  viewer_vote: "fire" | "needs_work" | null;
  viewer_vote_reasons: string[];
  created_at: string;
}

export interface CommunityFeedResponse {
  items: CommunityPost[];
  total: number;
}

export interface PublicUserProfile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  is_private: boolean;
  preferred_aesthetics: string[];
  published_outfits_count: number;
  received_likes_count: number;
  viewer_has_blocked: boolean;
  posts: CommunityPost[];
}

export interface BlockedUser {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  blocked_at: string;
}

export interface DripDuel {
  id: string;
  creator: CommunityAuthorSummary;
  title: string;
  fit_a_image_url: string;
  fit_b_image_url: string;
  occasion: string;
  aesthetic: string;
  status: "active" | "closed";
  closes_at: string | null;
  votes_a: number;
  votes_b: number;
  total_votes: number;
  pct_a: number;
  pct_b: number;
  viewer_choice: "A" | "B" | null;
  created_at: string;
}

export interface DripDuelListResponse {
  items: DripDuel[];
  total: number;
}

export interface AchievementBadge {
  slug: string;
  name: string;
  description: string;
  awarded_at: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  preferred_aesthetics: string[];
  valid_likes: number;
  weekly_valid_likes: number;
  published_outfits_count: number;
  rising_growth_score: number;
  badges: AchievementBadge[];
  highlight_note: string;
}

export interface DripfluencerLeaderboard {
  category: "weekly" | "all_time" | "aesthetic" | "rising";
  week_key: string | null;
  aesthetic_filter: string | null;
  featured_creators: LeaderboardEntry[];
  entries: LeaderboardEntry[];
  anti_fraud_note: string;
}

export interface CreatorHighlights {
  username: string;
  display_name: string;
  weekly_rank: number | null;
  all_time_rank: number | null;
  total_valid_likes: number;
  weekly_valid_likes: number;
  published_outfits_count: number;
  rising_growth_score: number;
  badges: AchievementBadge[];
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | string;
  content: string;
  analysis_mode: string;
  referenced_items: WardrobeItem[];
  created_at: string;
}

export interface ChatConversation {
  id: string;
  title: string;
  occasion_context: string | null;
  drip_check_id: string | null;
  created_at: string;
  messages: ChatMessage[];
}

export interface ChatConversationSummary {
  id: string;
  title: string;
  occasion_context: string | null;
  drip_check_id: string | null;
  message_count: number;
  last_message_preview: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  unread_count: number;
}

export interface MonetizationFeatureStatus {
  key: string;
  title: string;
  description: string;
  required_tier: string;
  available_now: boolean;
  requires_payment_integration: boolean;
}

export interface MonetizationOverview {
  current_tier: string;
  billing_provider_configured: boolean;
  notice: string;
  chat_messages_used_today: number;
  chat_daily_limit_free: number;
  features: MonetizationFeatureStatus[];
}
