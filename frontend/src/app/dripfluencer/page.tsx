import { PhasePreviewPage } from "@/components/PhaseStatusBanner";
import { AppShell } from "@/components/AppShell";

export default function DripfluencerPage() {
  return (
    <AppShell>
      <PhasePreviewPage
        phase={4}
        title="Dripfluencer Rankings"
        tagline="Transparent creator leaderboards powered by valid community engagement"
        description="Build your creator identity through published outfits and verified community likes across four fair, anti-fraud leaderboards."
        highlights={[
          "Weekly Dripfluencers competition rankings",
          "All-Time Legends lifetime engagement board",
          "Aesthetic-specific category leaderboards",
          "Rising Dripfluencers & achievement badges",
        ]}
      />
    </AppShell>
  );
}
