import { PhasePreviewPage } from "@/components/PhaseStatusBanner";
import { AppShell } from "@/components/AppShell";

export default function WardrobePage() {
  return (
    <AppShell>
      <PhasePreviewPage
        phase={2}
        title="AI Wardrobe & Gap Analysis"
        tagline="Your digital closet with automatic garment tagging"
        description="Upload individual T-shirts, shirts, trousers, cargos, jackets, hoodies, footwear, and accessories. Vision AI tags category, colours, formality, and aesthetics—with full manual editing and Wardrobe Gap Analysis."
        highlights={[
          "Auto-categorization across 9 clothing categories",
          "Main & secondary colour + formality extraction",
          "Editable AI tags & item management",
          "Wardrobe Gap Analysis (estimated versatility insights)",
        ]}
      />
    </AppShell>
  );
}
