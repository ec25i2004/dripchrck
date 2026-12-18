"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Crown,
  Flame,
  Heart,
  ShieldCheck,
  Sparkles,
  Swords,
  TrendingUp,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { DripDuelsSection } from "@/components/DripDuelsSection";
import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import { AESTHETICS } from "@/lib/constants";
import type { DripfluencerLeaderboard, UserMe } from "@/lib/types";

type LeaderboardTab = "weekly" | "all_time" | "aesthetic" | "rising";

export default function DripfluencerPage() {
  const [user, setUser] = useState<UserMe | null>(null);
  const [section, setSection] = useState<"leaderboards" | "duels">("leaderboards");
  const [category, setCategory] = useState<LeaderboardTab>("weekly");
  const [aestheticFilter, setAestheticFilter] = useState<string>(AESTHETICS[0]);
  const [board, setBoard] = useState<DripfluencerLeaderboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadBoard(cat: LeaderboardTab, aes: string) {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDripfluencerLeaderboard({
        category: cat,
        aesthetic: cat === "aesthetic" ? aes : undefined,
      });
      setBoard(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load leaderboards."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (getStoredToken()) {
      api
        .getMe()
        .then((me) => setUser(me))
        .catch(() => setUser(null));
    }
    loadBoard("weekly", AESTHETICS[0]);
  }, []);

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B4FF00]">
              <Crown className="h-3.5 w-3.5" />
              Phase 4 · Competition & Creator Rankings
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Dripfluencer & Duels
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Verified creator rankings powered by genuine community likes,
              achievement badges, and Fit A vs Fit B Drip Duels.
            </p>
          </div>

          <div className="flex rounded-2xl border border-white/10 bg-[#121216] p-1">
            <button
              type="button"
              onClick={() => setSection("leaderboards")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                section === "leaderboards"
                  ? "bg-[#B4FF00] text-black"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              Leaderboards
            </button>
            <button
              type="button"
              onClick={() => setSection("duels")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                section === "duels"
                  ? "bg-[#B4FF00] text-black"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Swords className="h-3.5 w-3.5" />
              Drip Duels
            </button>
          </div>
        </div>

        {section === "duels" ? (
          <DripDuelsSection currentUserId={user?.id} />
        ) : (
          <div className="space-y-6">
            {/* 4 Leaderboard Category Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#121216] p-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["weekly", "Weekly Dripfluencers", Flame],
                    ["all_time", "All-Time Legends", Crown],
                    ["aesthetic", "Aesthetic Rankings", Sparkles],
                    ["rising", "Rising Dripfluencers", TrendingUp],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setCategory(key);
                      loadBoard(key, aestheticFilter);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                      category === key
                        ? "bg-[#B4FF00] text-black"
                        : "border border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {category === "aesthetic" && (
                <select
                  value={aestheticFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAestheticFilter(val);
                    loadBoard("aesthetic", val);
                  }}
                  className="rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs font-semibold text-white"
                >
                  {AESTHETICS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {board?.anti_fraud_note && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#B4FF00]/25 bg-[#B4FF00]/10 px-4 py-3 text-xs text-[#E8FFAD]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B4FF00]" />
                <span>
                  {board.anti_fraud_note}
                  {board.week_key ? ` · Active Week: ${board.week_key}` : ""}
                </span>
              </div>
            )}

            {error && (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                {error}
              </div>
            )}

            {loading ? (
              <div className="py-12 text-center text-sm text-zinc-400">
                Calculating verified rankings...
              </div>
            ) : !board || board.entries.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/15 bg-[#101014] p-10 text-center space-y-3">
                <Crown className="mx-auto h-7 w-7 text-[#B4FF00]" />
                <p className="font-display text-lg font-bold text-white">
                  No ranked creators in this category yet
                </p>
                <p className="text-xs text-zinc-400">
                  Publish outfits to the Community Feed and earn verified likes to
                  climb the Dripfluencer leaderboard.
                </p>
                <Link
                  href="/community"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-4 py-2.5 text-xs font-bold text-black"
                >
                  Post to Community
                </Link>
              </div>
            ) : (
              <>
                {/* Featured Creators Spotlight */}
                {board.featured_creators.length > 0 && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {board.featured_creators.map((creator, idx) => (
                      <Link
                        key={`${creator.user_id}-${idx}`}
                        href={`/users/${creator.username}`}
                        className="flex items-center justify-between gap-4 rounded-3xl border border-[#B4FF00]/30 bg-gradient-to-br from-[#161812] to-[#121216] p-5 hover:border-[#B4FF00] transition-colors"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          {creator.avatar_url ? (
                            <img
                              src={resolveMediaUrl(creator.avatar_url)}
                              alt={creator.display_name}
                              className="h-14 w-14 shrink-0 rounded-2xl object-cover border border-[#B4FF00]/40"
                            />
                          ) : (
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#B4FF00] font-display text-xl font-bold text-black">
                              {creator.display_name.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-widest text-[#B4FF00]">
                              Featured · {creator.highlight_note}
                            </span>
                            <p className="truncate font-display text-lg font-bold text-white">
                              {creator.display_name}
                            </p>
                            <p className="truncate text-xs text-zinc-400">
                              @{creator.username} ·{" "}
                              {creator.published_outfits_count} fits
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-display text-2xl font-bold text-[#B4FF00]">
                            {creator.valid_likes}
                          </p>
                          <p className="text-[11px] text-zinc-400">valid likes</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                {/* Full Leaderboard Rows */}
                <div className="space-y-3">
                  {board.entries.map((entry) => (
                    <Link
                      key={entry.user_id}
                      href={`/users/${entry.username}`}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#121216] p-4 hover:border-[#B4FF00]/45 transition-colors"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold ${
                            entry.rank === 1
                              ? "bg-[#B4FF00] text-black"
                              : entry.rank <= 3
                                ? "bg-white text-black"
                                : "bg-white/[0.06] text-zinc-300"
                          }`}
                        >
                          #{entry.rank}
                        </div>

                        {entry.avatar_url ? (
                          <img
                            src={resolveMediaUrl(entry.avatar_url)}
                            alt={entry.display_name}
                            className="h-11 w-11 shrink-0 rounded-full object-cover border border-white/15"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.08] font-display text-sm font-bold text-white">
                            {entry.display_name.slice(0, 1).toUpperCase()}
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-bold text-white">
                              {entry.display_name}
                            </p>
                            <span className="text-xs text-zinc-400">
                              @{entry.username}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {entry.badges.slice(0, 3).map((b) => (
                              <span
                                key={b.slug}
                                title={b.description}
                                className="inline-flex items-center gap-1 rounded-md bg-[#B4FF00]/10 px-2 py-0.5 text-[10px] font-semibold text-[#B4FF00]"
                              >
                                <Award className="h-2.5 w-2.5" />
                                {b.name}
                              </span>
                            ))}
                            {entry.preferred_aesthetics.slice(0, 2).map((aes) => (
                              <span
                                key={aes}
                                className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] text-zinc-300"
                              >
                                {aes}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-5 shrink-0">
                        <div className="text-right">
                          <div className="inline-flex items-center gap-1 font-display text-lg font-bold text-white">
                            <Heart className="h-4 w-4 text-rose-400 fill-rose-400" />
                            {entry.valid_likes}
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            {entry.published_outfits_count} fits ·{" "}
                            {entry.highlight_note}
                          </p>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
