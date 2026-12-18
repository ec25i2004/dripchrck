export const OCCASIONS = [
  "College",
  "Date",
  "Wedding",
  "Party",
  "Interview",
  "Fest",
  "Casual Hangout",
  "Travel",
] as const;

export const AESTHETICS = [
  "Streetwear",
  "Minimalist",
  "Old Money",
  "Korean",
  "Casual",
  "Y2K",
  "Smart Casual",
] as const;

export const WARDROBE_CATEGORIES = [
  "T-shirts",
  "Shirts",
  "Trousers",
  "Jeans",
  "Cargo pants",
  "Jackets",
  "Hoodies",
  "Footwear",
  "Accessories",
] as const;

export const FORMALITY_LEVELS = [
  "Casual",
  "Street",
  "Smart Casual",
  "Semi-Formal",
  "Formal",
] as const;

export const IMPROVE_FIT_PRESETS = [
  "Make it more streetwear",
  "Make it more formal",
  "Make it cleaner",
  "Make it trendier",
  "Make it more suitable for a date",
  "Suggest alternatives using my wardrobe",
] as const;

export const NEEDS_WORK_REASONS = [
  "Colours clash.",
  "Wrong footwear.",
  "Doesn't fit occasion.",
  "Doesn't fit aesthetic.",
  "Poor layering.",
] as const;

export const REPORT_REASONS = [
  "Spam or promotional content",
  "Harassment or abusive behaviour",
  "Inappropriate or explicit imagery",
  "Impersonation or stolen outfit photo",
  "Off-topic / not fashion related",
] as const;

export type Occasion = (typeof OCCASIONS)[number];
export type Aesthetic = (typeof AESTHETICS)[number];

export const NAV_ITEMS = [
  { href: "/", label: "Home", shortLabel: "Home", key: "home", phase: 1 },
  { href: "/drip-check", label: "Drip Check", shortLabel: "Check", key: "drip-check", phase: 1 },
  { href: "/fit-roulette", label: "Fit Roulette", shortLabel: "Roulette", key: "fit-roulette", phase: 1 },
  { href: "/wardrobe", label: "Wardrobe", shortLabel: "Closet", key: "wardrobe", phase: 1 },
  { href: "/community", label: "Community", shortLabel: "Feed", key: "community", phase: 1 },
  { href: "/dripfluencer", label: "Dripfluencer", shortLabel: "Ranks", key: "dripfluencer", phase: 1 },
  { href: "/profile", label: "Profile", shortLabel: "Profile", key: "profile", phase: 1 },
] as const;
