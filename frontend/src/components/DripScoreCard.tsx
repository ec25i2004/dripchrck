"use client";

import React from "react";
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Gem,
  Info,
  Scissors,
  Sparkles,
  Trash2,
  TrendingUp,
  Wrench,
  Zap,
} from "lucide-react";

import { resolveMediaUrl } from "@/lib/api";
import type { DripCheckDetail } from "@/lib/types";

interface DripScoreCardProps {
  analysis: DripCheckDetail;
  onToggleSave?: (nextSaved: boolean) => void;
  onDelete?: () => void;
  busy?: boolean;
}

const BREAKDOWN_LABELS: Array<{
  key: keyof DripCheckDetail["breakdown"];
  label: string;
}> = [
  { key: "colour_harmony", label: "Colour Harmony" },
  { key: "occasion_match", label: "Occasion Match" },
  { key: "aesthetic_match", label: "Aesthetic Match" },
  { key: "fit_proportions", label: "Fit & Proportions" },
  { key: "accessories", label: "Accessories" },
];

export function DripScoreCard({
  analysis,
  onToggleSave,
  onDelete,
  busy = false,
}: DripScoreCardProps) {
  const isDemoMode = analysis.analysis_mode !== "openai_vision";

  return (
    <div className="space-y-6">
      {/* Uncertainty / Mode Banner */}
      {(isDemoMode || analysis.uncertainty_notice) && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-200">
                {isDemoMode
                  ? "Demo / Heuristic Analysis Mode Active"
                  : "Image Visibility Note"}
              </p>
              <p className="text-xs leading-relaxed text-amber-100/90">
                {analysis.uncertainty_notice ||
                  "Running deterministic heuristic image analysis because OPENAI_API_KEY is not configured."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Top Hero Card: Photo + Drip Score + Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Outfit Photo */}
        <div className="lg:col-span-5">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#121216]">
            <img
              src={resolveMediaUrl(analysis.image_url)}
              alt={`${analysis.aesthetic} outfit for ${analysis.occasion}`}
              className="aspect-[3/4] w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#B4FF00] px-3 py-1 text-xs font-bold text-black">
                  {analysis.occasion}
                </span>
                <span className="rounded-full border border-white/20 bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
                  {analysis.aesthetic}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Score & Breakdown */}
        <div className="flex flex-col justify-between gap-5 rounded-3xl border border-white/10 bg-[#121216] p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
                  Drip Score
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-display text-5xl font-bold tracking-tight text-[#B4FF00] sm:text-6xl">
                    {analysis.overall_score.toFixed(1)}
                  </span>
                  <span className="text-lg font-semibold text-zinc-400">/ 10</span>
                </div>
              </div>

              <div className="rounded-2xl border border-[#B4FF00]/25 bg-[#B4FF00]/10 px-4 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#B4FF00]">
                  <TrendingUp className="h-3.5 w-3.5" />
                  Potential Score
                </div>
                <p className="mt-0.5 font-display text-2xl font-bold text-white">
                  {analysis.potential_improved_score.toFixed(1)}
                  <span className="text-xs font-normal text-zinc-400"> / 10</span>
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-zinc-200">
              {analysis.outfit_explanation}
            </p>
          </div>

          {/* 5-Axis Breakdown */}
          <div className="space-y-3 border-t border-white/10 pt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Structured Score Breakdown
            </p>
            {BREAKDOWN_LABELS.map(({ key, label }) => {
              const score = analysis.breakdown[key];
              const pct = Math.min(100, Math.max(8, (score / 10) * 100));
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-300">{label}</span>
                    <span className="font-display font-bold text-white">
                      {score.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-[#B4FF00] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {onToggleSave && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onToggleSave(!analysis.is_saved)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
                    analysis.is_saved
                      ? "bg-[#B4FF00] text-black"
                      : "border border-white/15 bg-white/[0.05] text-white hover:bg-white/[0.1]"
                  }`}
                >
                  {analysis.is_saved ? (
                    <>
                      <BookmarkCheck className="h-4 w-4" />
                      Saved to History
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" />
                      Save Result
                    </>
                  )}
                </button>
              )}

              <span
                title="Scheduled for Phase 2 alongside Wardrobe Intelligence"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-zinc-400"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#B4FF00]" />
                Improve My Fit (Phase 2)
              </span>
            </div>

            {onDelete && (
              <button
                type="button"
                disabled={busy}
                onClick={onDelete}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Detected Items */}
      {analysis.detected_items.length > 0 && (
        <div className="rounded-3xl border border-white/10 bg-[#121216] p-5 sm:p-6">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-zinc-400">
            Detected Garments & Elements
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {analysis.detected_items.map((item, idx) => (
              <div
                key={`${item.category}-${idx}`}
                className="rounded-2xl border border-white/10 bg-[#0A0A0D] p-3.5"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-[#B4FF00]">
                  {item.category}
                </p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {item.colour} · {item.fit}
                </p>
                {item.notes && (
                  <p className="mt-1 text-xs text-zinc-400">{item.notes}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Feedback Grid: What's Working, Needs Work, Quick Fixes */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-white/10 bg-[#121216] p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B4FF00]">
            <CheckCircle2 className="h-4 w-4" />
            What&apos;s Working
          </div>
          <ul className="mt-3 space-y-2.5 text-sm text-zinc-200">
            {analysis.whats_working.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B4FF00]" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#121216] p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            Needs Work
          </div>
          <ul className="mt-3 space-y-2.5 text-sm text-zinc-200">
            {analysis.needs_work.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#121216] p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-sky-300">
            <Zap className="h-4 w-4" />
            Quick Fixes
          </div>
          <ul className="mt-3 space-y-2.5 text-sm text-zinc-200">
            {analysis.quick_fixes.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-300" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Accessories & Grooming Suggestions */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-white/10 bg-[#121216] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Gem className="h-4 w-4 text-[#B4FF00]" />
              Accessory Suggestions
            </div>
            <span className="text-[11px] text-zinc-400">Optional upgrades</span>
          </div>
          <div className="mt-4 space-y-3">
            {analysis.accessory_suggestions.map((acc, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-white/10 bg-[#0A0A0D] p-3.5"
              >
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#B4FF00]">
                  {acc.category}
                </span>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  {acc.suggestion}
                </p>
                <p className="mt-1 text-xs text-zinc-400">{acc.why}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#121216] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Scissors className="h-4 w-4 text-[#B4FF00]" />
              Grooming Suggestions
            </div>
            <span className="text-[11px] text-zinc-400">Respectful & optional</span>
          </div>
          <div className="mt-4 space-y-3">
            {analysis.grooming_suggestions.map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-white/10 bg-[#0A0A0D] p-3.5"
              >
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#B4FF00]">
                  {item.area}
                </span>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  {item.suggestion}
                </p>
                <p className="mt-1 text-xs text-zinc-400">{item.why}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Metadata footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <Wrench className="h-3 w-3" />
          Engine: {analysis.model_name} ({analysis.analysis_mode})
        </span>
        <span>Analyzed {new Date(analysis.created_at).toLocaleString()}</span>
      </div>
    </div>
  );
}
