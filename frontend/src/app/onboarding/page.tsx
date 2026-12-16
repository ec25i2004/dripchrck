"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Sparkles } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { api, getStoredToken } from "@/lib/api";
import { AESTHETICS } from "@/lib/constants";
import type { UserMe } from "@/lib/types";

const FIT_OPTIONS = ["Oversized", "Relaxed", "Tailored", "Slim", "Mixed"];

export default function OnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserMe | null>(null);
  const [selectedAesthetics, setSelectedAesthetics] = useState<string[]>([]);
  const [fitPreference, setFitPreference] = useState<string>("");
  const [groomingOptIn, setGroomingOptIn] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/auth");
      return;
    }
    api
      .getMe()
      .then((me) => {
        setUser(me);
        if (me.profile.preferred_aesthetics?.length) {
          setSelectedAesthetics(me.profile.preferred_aesthetics);
        }
      })
      .catch(() => router.replace("/auth"));
  }, [router]);

  function toggleAesthetic(style: string) {
    setSelectedAesthetics((prev) =>
      prev.includes(style) ? prev.filter((item) => item !== style) : [...prev, style]
    );
  }

  async function handleFinish(skipOptional: boolean) {
    setError(null);
    setSaving(true);
    try {
      await api.completeOnboarding({
        preferred_aesthetics: selectedAesthetics,
        style_preferences: skipOptional
          ? {}
          : {
              default_fit: fitPreference || undefined,
              include_grooming_tips: groomingOptIn,
            },
        skip_optional: skipOptional,
      });
      router.push("/drip-check");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save onboarding.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell user={user}>
      <div className="mx-auto max-w-2xl py-4">
        <div className="rounded-3xl border border-white/10 bg-[#121216] p-6 sm:p-8 space-y-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#B4FF00]/10 px-3 py-1 text-xs font-bold text-[#B4FF00]">
              <Sparkles className="h-3.5 w-3.5" />
              Style Calibration
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
              What aesthetics match your rotation?
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Pick one or more aesthetics to personalize your Drip Check defaults.
              Everything optional can be skipped.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              {error}
            </div>
          )}

          {/* Aesthetic Multi-Select */}
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Preferred Aesthetics
            </p>
            <div className="flex flex-wrap gap-2.5">
              {AESTHETICS.map((style) => {
                const active = selectedAesthetics.includes(style);
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() => toggleAesthetic(style)}
                    className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold transition-all ${
                      active
                        ? "bg-[#B4FF00] text-black shadow-[0_0_20px_rgba(180,255,0,0.2)]"
                        : "border border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    {active && <Check className="h-4 w-4 stroke-[2.6]" />}
                    {style}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Style Preferences */}
          <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0D] p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Optional Fashion Preferences
              </p>
              <span className="text-[11px] text-zinc-500">Optional</span>
            </div>

            <div>
              <p className="mb-2 text-xs text-zinc-300">Preferred silhouette</p>
              <div className="flex flex-wrap gap-2">
                {FIT_OPTIONS.map((fit) => (
                  <button
                    key={fit}
                    type="button"
                    onClick={() =>
                      setFitPreference((prev) => (prev === fit ? "" : fit))
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      fitPreference === fit
                        ? "bg-white text-black"
                        : "border border-white/10 bg-[#141419] text-zinc-300 hover:text-white"
                    }`}
                  >
                    {fit}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 pt-1 cursor-pointer">
              <span className="text-xs text-zinc-300">
                Include optional hairstyle & grooming suggestions in Drip Checks
              </span>
              <input
                type="checkbox"
                checked={groomingOptIn}
                onChange={(e) => setGroomingOptIn(e.target.checked)}
                className="h-4 w-4 accent-[#B4FF00]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleFinish(true)}
              className="rounded-2xl border border-white/15 px-5 py-3 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06] hover:text-white transition-colors"
            >
              Skip Optional Questions
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleFinish(false)}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#B4FF00] px-6 py-3.5 text-sm font-bold text-black hover:bg-[#c8ff3d] disabled:opacity-60 transition-colors"
            >
              {saving ? "Saving..." : "Continue to Drip Check"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
