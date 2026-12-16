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

export type Occasion = (typeof OCCASIONS)[number];
export type Aesthetic = (typeof AESTHETICS)[number];

export const NAV_ITEMS = [
  { href: "/", label: "Home", shortLabel: "Home", key: "home", phase: 1 },
  { href: "/drip-check", label: "Drip Check", shortLabel: "Check", key: "drip-check", phase: 1 },
  { href: "/fit-roulette", label: "Fit Roulette", shortLabel: "Roulette", key: "fit-roulette", phase: 2 },
  { href: "/wardrobe", label: "Wardrobe", shortLabel: "Closet", key: "wardrobe", phase: 2 },
  { href: "/community", label: "Community", shortLabel: "Feed", key: "community", phase: 3 },
  { href: "/dripfluencer", label: "Dripfluencer", shortLabel: "Ranks", key: "dripfluencer", phase: 4 },
  { href: "/profile", label: "Profile", shortLabel: "Profile", key: "profile", phase: 1 },
] as const;
