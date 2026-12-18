"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Crown,
  Dices,
  Flame,
  Shirt,
  Sparkles,
  TrendingUp,
  User as UserIcon,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import type { DripCheckSummary, HealthStatus, UserMe } from "@/lib/types";

export default function HomePage() {
  const [user, setUser] = useState<UserMe | null>(null);
  const [recentChecks, setRecentChecks] = useState<DripCheckSummary[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const h = await api.health();
        if (active) setHealth(h);
      } catch {
        // backend may still be starting
      }

      if (getStoredToken()) {
        try {
          const [me, list] = await Promise.all([
            api.getMe(),
            api.listDripChecks({ limit: 6 }),
          ]);
          if (active) {
            setUser(me);
            setRecentChecks(list.items);
          }
        } catch {
          if (active) setUser(null);
        }
      }
      if (active) setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const avgScore =
    recentChecks.length > 0
      ? (
          recentChecks.reduce((sum, item) => sum + item.overall_score, 0) /
          recentChecks.length
        ).toFixed(1)
      : null;

  return (
    <AppShell user={user}>
      <div className="space-y-8">
        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#121216] p-6 sm:p-10">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#B4FF00]/12 blur-3xl" />

          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#B4FF00]/30 bg-[#B4FF00]/10 px-3 py-1 text-xs font-semibold text-[#B4FF00]">
              <Sparkles className="h-3.5 w-3.5" />
              {health?.ai_mode === "openai_vision"
                ? "AI Vision Stylist Live · Phase 4"
                : "DripCheck Full Platform · Phases 1–4 Live"}
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
              Does this fit{" "}
              <span className="text-[#B4FF00]">actually go hard?</span>
            </h1>

            <p className="text-sm leading-relaxed text-zinc-300 sm:text-base">
              Upload your full-body fit, digitize your closet with AI tagging,
              spin Fit Roulette from clothes you own, and get an explainable Drip
              Score with actionable upgrades.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={user ? "/drip-check" : "/auth"}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#B4FF00] px-6 py-3.5 text-sm font-bold text-black shadow-[0_0_25px_rgba(180,255,0,0.22)] hover:bg-[#c8ff3d] transition-colors"
              >
                {user ? "Run a Drip Check" : "Start Your First Drip Check"}
                <ArrowRight className="h-4 w-4" />
              </Link>

              {user && !user.onboarding_completed && (
                <Link
                  href="/onboarding"
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.05] px-5 py-3.5 text-sm font-semibold text-white hover:bg-white/[0.1] transition-colors"
                >
                  Pick Your Aesthetics
                </Link>
              )}

              {!user && !loading && (
                <Link
                  href="/auth?mode=login"
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.05] px-5 py-3.5 text-sm font-semibold text-white hover:bg-white/[0.1] transition-colors"
                >
                  Log In
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* User Stats + Recent Drip Checks */}
        {user && (
          <section className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-[#121216] p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Your Drip Checks
                </p>
                <p className="mt-1 font-display text-3xl font-bold text-white">
                  {recentChecks.length}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#121216] p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Average Drip Score
                </p>
                <p className="mt-1 font-display text-3xl font-bold text-[#B4FF00]">
                  {avgScore ? `${avgScore} / 10` : "—"}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#121216] p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Preferred Aesthetics
                </p>
                <p className="mt-2 truncate text-sm font-semibold text-white">
                  {user.profile.preferred_aesthetics.length > 0
                    ? user.profile.preferred_aesthetics.join(" · ")
                    : "Not set yet"}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <h2 className="font-display text-xl font-bold">
                Recent Drip Checks
              </h2>
              <Link
                href="/drip-check"
                className="text-xs font-semibold text-[#B4FF00] hover:underline"
              >
                New Check +
              </Link>
            </div>

            {recentChecks.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/15 bg-[#101014] p-8 text-center">
                <p className="text-sm font-medium text-zinc-300">
                  No outfit checks yet. Drop your first fit photo to get your
                  Drip Score.
                </p>
                <Link
                  href="/drip-check"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-4 py-2.5 text-xs font-bold text-black"
                >
                  Upload First Fit
                </Link>
              </div>
            ) : (
              <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                {recentChecks.map((item) => (
                  <Link
                    key={item.id}
                    href={`/drip-check/${item.id}`}
                    className="group overflow-hidden rounded-2xl border border-white/10 bg-[#121216] transition-all hover:border-[#B4FF00]/50"
                  >
                    <div className="relative aspect-[3/4] overflow-hidden bg-black">
                      <img
                        src={resolveMediaUrl(item.image_url)}
                        alt={`${item.aesthetic} fit`}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute right-2.5 top-2.5 rounded-full bg-black/80 px-2.5 py-1 font-display text-xs font-bold text-[#B4FF00] backdrop-blur-md border border-[#B4FF00]/30">
                        {item.overall_score.toFixed(1)}
                      </div>
                    </div>
                    <div className="p-3">
                      <p className="truncate text-xs font-bold text-white">
                        {item.occasion}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {item.aesthetic} · Potential{" "}
                        {item.potential_improved_score.toFixed(1)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Platform Modules Overview */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white">
              Explore DripCheck
            </h2>
            <span className="text-xs text-zinc-400">
              Discover → Style → Check → Improve → Post → Compete
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Link
              href="/drip-check"
              className="rounded-2xl border border-[#B4FF00]/30 bg-[#121216] p-5 hover:border-[#B4FF00] transition-colors"
            >
              <div className="flex items-center justify-between">
                <Sparkles className="h-5 w-5 text-[#B4FF00]" />
                <span className="rounded-full bg-[#B4FF00]/15 px-2 py-0.5 text-[10px] font-bold text-[#B4FF00]">
                  LIVE
                </span>
              </div>
              <h3 className="mt-3 font-display text-base font-bold">
                Drip Check & Improve
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Full-body AI fit evaluation, Drip Score breakdown, and Improve My
                Fit upgrades.
              </p>
            </Link>

            <Link
              href="/fit-roulette"
              className="rounded-2xl border border-[#B4FF00]/30 bg-[#121216] p-5 hover:border-[#B4FF00] transition-colors"
            >
              <div className="flex items-center justify-between">
                <Dices className="h-5 w-5 text-[#B4FF00]" />
                <span className="rounded-full bg-[#B4FF00]/15 px-2 py-0.5 text-[10px] font-bold text-[#B4FF00]">
                  LIVE
                </span>
              </div>
              <h3 className="mt-3 font-display text-base font-bold">
                Fit Roulette
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Weighted outfit generator pulled strictly from clothes you own.
              </p>
            </Link>

            <Link
              href="/wardrobe"
              className="rounded-2xl border border-[#B4FF00]/30 bg-[#121216] p-5 hover:border-[#B4FF00] transition-colors"
            >
              <div className="flex items-center justify-between">
                <Shirt className="h-5 w-5 text-[#B4FF00]" />
                <span className="rounded-full bg-[#B4FF00]/15 px-2 py-0.5 text-[10px] font-bold text-[#B4FF00]">
                  LIVE
                </span>
              </div>
              <h3 className="mt-3 font-display text-base font-bold">
                AI Wardrobe
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Auto-tagged digital closet & wardrobe gap intelligence.
              </p>
            </Link>

            <Link
              href="/community"
              className="rounded-2xl border border-[#B4FF00]/30 bg-[#121216] p-5 hover:border-[#B4FF00] transition-colors"
            >
              <div className="flex items-center justify-between">
                <Flame className="h-5 w-5 text-[#B4FF00]" />
                <span className="rounded-full bg-[#B4FF00]/15 px-2 py-0.5 text-[10px] font-bold text-[#B4FF00]">
                  LIVE
                </span>
              </div>
              <h3 className="mt-3 font-display text-base font-bold">
                Community & Duels
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Share fits, vote Fire or Needs Work, and battle in Fit A vs Fit
                B Drip Duels.
              </p>
            </Link>

            <Link
              href="/dripfluencer"
              className="rounded-2xl border border-[#B4FF00]/30 bg-[#121216] p-5 hover:border-[#B4FF00] transition-colors"
            >
              <div className="flex items-center justify-between">
                <Crown className="h-5 w-5 text-[#B4FF00]" />
                <span className="rounded-full bg-[#B4FF00]/15 px-2 py-0.5 text-[10px] font-bold text-[#B4FF00]">
                  LIVE
                </span>
              </div>
              <h3 className="mt-3 font-display text-base font-bold">
                Dripfluencer Ranks
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Weekly, All-Time, Aesthetic, and Rising creator leaderboards
                with badges.
              </p>
            </Link>

            <Link
              href="/profile"
              className="rounded-2xl border border-[#B4FF00]/30 bg-[#121216] p-5 hover:border-[#B4FF00] transition-colors"
            >
              <div className="flex items-center justify-between">
                <UserIcon className="h-5 w-5 text-[#B4FF00]" />
                <span className="rounded-full bg-[#B4FF00]/15 px-2 py-0.5 text-[10px] font-bold text-[#B4FF00]">
                  LIVE
                </span>
              </div>
              <h3 className="mt-3 font-display text-base font-bold">
                Profile & History
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Manage preferred aesthetics, privacy settings, saved fits, and
                published posts.
              </p>
            </Link>
          </div>
        </section>

        {/* Quick Style Standard Note */}
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0D0D11] px-4 py-3 text-xs text-zinc-400">
          <TrendingUp className="h-4 w-4 shrink-0 text-[#B4FF00]" />
          <span>
            Every Drip Score is computed by our structured scoring rubric from
            visible garment, colour, occasion, fit, and accessory signals—never
            random LLM numbers.
          </span>
        </div>
      </div>
    </AppShell>
  );
}
