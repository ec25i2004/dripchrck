import { PhasePreviewPage } from "@/components/PhaseStatusBanner";
import { AppShell } from "@/components/AppShell";

export default function FitRoulettePage() {
  return (
    <AppShell>
      <PhasePreviewPage
        phase={2}
        title="Fit Roulette"
        tagline="Weighted outfit combinations strictly from clothes you own"
        description="Fit Roulette pairs your uploaded Wardrobe items with occasion and aesthetic rules—avoiding incompatible mixes, calculating a Drip Score for each combo, and letting you swap pieces or send any fit straight to Drip Check."
        highlights={[
          "Occasion & aesthetic weighted selection",
          "Strict owned-clothes-only combinations",
          "Swap or remove individual garments",
          "One-tap send combination to Drip Check",
        ]}
      />
    </AppShell>
  );
}
