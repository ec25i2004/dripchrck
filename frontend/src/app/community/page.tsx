import { PhasePreviewPage } from "@/components/PhaseStatusBanner";
import { AppShell } from "@/components/AppShell";

export default function CommunityPage() {
  return (
    <AppShell>
      <PhasePreviewPage
        phase={3}
        title="Community Feed & Drip Duel"
        tagline="Image-first social fits, structured voting & Fit A vs Fit B battles"
        description="Share your Drip Checked outfits with the community, vote Fire or Needs Work with structured constructive reasons, and launch Fit A vs Fit B Drip Duels for real-world occasions."
        highlights={[
          "Image-first feed filtered by occasion & aesthetic",
          "Fire / Needs Work structured constructive voting",
          "Fit A vs Fit B Drip Duels with anti-duplicate votes",
          "Reporting, user blocking & moderation guardrails",
        ]}
      />
    </AppShell>
  );
}
