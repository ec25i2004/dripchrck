"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Dices,
  Gem,
  Loader2,
  RefreshCw,
  Send,
  Shirt,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import { AESTHETICS, OCCASIONS } from "@/lib/constants";
import type {
  FitRouletteCombo,
  SavedOutfit,
  UserMe,
} from "@/lib/types";

export default function FitRoulettePage() {
  const router = useRouter();

  const [user, setUser] = useState<UserMe | null>(null);
  const [occasion, setOccasion] = useState<string>(OCCASIONS[0]);
  const [aesthetic, setAesthetic] = useState<string>(AESTHETICS[0]);
  const [includeOuterwear, setIncludeOuterwear] = useState(true);

  const [combos, setCombos] = useState<FitRouletteCombo[]>([]);
  const [wardrobeCount, setWardrobeCount] = useState<number>(0);
  const [savedOutfits, setSavedOutfits] = useState<SavedOutfit[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busyComboId, setBusyComboId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/auth?mode=login");
      return;
    }

    Promise.all([
      api.getMe(),
      api.listWardrobeItems(),
      api.listSavedOutfits(),
    ])
      .then(([me, wardrobe, saved]) => {
        setUser(me);
        if (me.profile.preferred_aesthetics?.length > 0) {
          const pref = me.profile.preferred_aesthetics[0];
          if ((AESTHETICS as readonly string[]).includes(pref)) {
            setAesthetic(pref);
          }
        }
        setWardrobeCount(wardrobe.total);
        setSavedOutfits(saved.items);
      })
      .catch(() => router.replace("/auth?mode=login"))
      .finally(() => setLoading(false));
  }, [router]);

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.generateFitRoulette({
        occasion,
        aesthetic,
        count: 3,
        include_outerwear: includeOuterwear,
      });
      setCombos(res.combinations);
      setWardrobeCount(res.wardrobe_count);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate outfits."
      );
    } finally {
      setGenerating(false);
    }
  }

  function handleRemoveItemFromCombo(comboId: string, itemId: string) {
    setCombos((prev) =>
      prev.map((c) => {
        if (c.combo_id !== comboId) return c;
        const remaining = c.items.filter((i) => i.id !== itemId);
        return { ...c, items: remaining };
      })
    );
  }

  async function handleSwapItem(combo: FitRouletteCombo, itemId: string) {
    setBusyComboId(combo.combo_id);
    setError(null);
    try {
      const res = await api.replaceFitRouletteItem({
        occasion: combo.occasion,
        aesthetic: combo.aesthetic,
        current_item_ids: combo.items.map((i) => i.id),
        replace_item_id: itemId,
      });
      if (!res.updated_combo) {
        setStatusMsg(
          "No alternative item in that category is available in your wardrobe yet."
        );
        return;
      }
      setCombos((prev) =>
        prev.map((c) => (c.combo_id === combo.combo_id ? res.updated_combo! : c))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to swap item.");
    } finally {
      setBusyComboId(null);
    }
  }

  async function handleSaveCombo(combo: FitRouletteCombo) {
    if (combo.items.length === 0) return;
    setBusyComboId(combo.combo_id);
    setError(null);
    setStatusMsg(null);
    try {
      const saved = await api.saveFitRouletteOutfit({
        title: combo.title,
        occasion: combo.occasion,
        aesthetic: combo.aesthetic,
        wardrobe_item_ids: combo.items.map((i) => i.id),
        estimated_drip_score: combo.drip_score,
        explanation: combo.explanation,
        accessory_recommendations: combo.accessory_recommendations,
      });
      setSavedOutfits((prev) => [saved, ...prev]);
      setStatusMsg(`Saved "${saved.title}" to your outfits.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save outfit.");
    } finally {
      setBusyComboId(null);
    }
  }

  async function handleSendToDripCheck(combo: FitRouletteCombo) {
    if (combo.items.length === 0) return;
    setBusyComboId(combo.combo_id);
    setError(null);
    try {
      const analysis = await api.sendFitToDripCheck({
        occasion: combo.occasion,
        aesthetic: combo.aesthetic,
        wardrobe_item_ids: combo.items.map((i) => i.id),
        save_result: true,
      });
      router.push(`/drip-check/${analysis.id}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send to Drip Check."
      );
      setBusyComboId(null);
    }
  }

  async function handleDeleteSaved(id: string) {
    try {
      await api.deleteSavedOutfit(id);
      setSavedOutfits((prev) => prev.filter((o) => o.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete outfit.");
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="py-16 text-center text-sm text-zinc-400">
          Loading Fit Roulette...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell user={user}>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B4FF00]">
              <Dices className="h-3.5 w-3.5" />
              Phase 2 · Weighted Outfit Generator
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Fit Roulette
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Generate occasion-ready combinations strictly from your own
              wardrobe ({wardrobeCount} pieces available).
            </p>
          </div>
          <Link
            href="/wardrobe"
            className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/[0.08]"
          >
            <Shirt className="h-4 w-4 text-[#B4FF00]" />
            Manage Wardrobe
          </Link>
        </div>

        {/* Selector Card */}
        <div className="rounded-3xl border border-white/10 bg-[#121216] p-6 space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
                Occasion
              </p>
              <div className="flex flex-wrap gap-2">
                {OCCASIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setOccasion(item)}
                    className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      occasion === item
                        ? "bg-[#B4FF00] text-black"
                        : "border border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
                Target Aesthetic
              </p>
              <div className="flex flex-wrap gap-2">
                {AESTHETICS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setAesthetic(item)}
                    className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      aesthetic === item
                        ? "bg-white text-black"
                        : "border border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeOuterwear}
                onChange={(e) => setIncludeOuterwear(e.target.checked)}
                className="h-4 w-4 accent-[#B4FF00]"
              />
              Include jackets / layering when available
            </label>

            <button
              type="button"
              disabled={generating || wardrobeCount === 0}
              onClick={handleGenerate}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#B4FF00] px-6 py-3.5 text-sm font-bold text-black hover:bg-[#c8ff3d] disabled:opacity-50 transition-colors"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating Fits...
                </>
              ) : (
                <>
                  <Dices className="h-4 w-4" />
                  {combos.length > 0 ? "Generate Another Mix" : "Spin Fit Roulette"}
                </>
              )}
            </button>
          </div>
        </div>

        {wardrobeCount === 0 && (
          <div className="rounded-3xl border border-dashed border-white/15 bg-[#101014] p-8 text-center space-y-3">
            <p className="font-display text-base font-bold text-white">
              Add items to your Wardrobe first
            </p>
            <p className="text-xs text-zinc-400">
              Fit Roulette only builds outfits from clothes you actually own.
            </p>
            <Link
              href="/wardrobe"
              className="inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-4 py-2.5 text-xs font-bold text-black"
            >
              Upload Clothes Now
            </Link>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-2xl border border-[#B4FF00]/30 bg-[#B4FF00]/10 px-4 py-3 text-xs text-[#E8FFAD]">
            {statusMsg}
          </div>
        )}

        {/* Generated Combinations */}
        {combos.length > 0 && (
          <div className="space-y-6">
            {combos.map((combo) => {
              const isBusy = busyComboId === combo.combo_id;
              return (
                <div
                  key={combo.combo_id}
                  className="rounded-3xl border border-white/10 bg-[#121216] p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <span className="rounded-full bg-[#B4FF00]/15 px-3 py-1 text-[11px] font-bold text-[#B4FF00]">
                        {combo.occasion} · {combo.aesthetic}
                      </span>
                      <h2 className="mt-2 font-display text-xl font-bold">
                        {combo.title}
                      </h2>
                    </div>

                    <div className="rounded-2xl border border-[#B4FF00]/30 bg-[#0A0A0D] px-4 py-2 text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Drip Score
                      </p>
                      <p className="font-display text-2xl font-bold text-[#B4FF00]">
                        {combo.drip_score.toFixed(1)}
                        <span className="text-xs font-normal text-zinc-400">
                          {" "}
                          / 10
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Visual Outfit Composition Grid */}
                  <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-5">
                    {combo.items.map((item) => (
                      <div
                        key={item.id}
                        className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#0A0A0D]"
                      >
                        <div>
                          <div className="relative aspect-square bg-black">
                            <img
                              src={resolveMediaUrl(item.image_url)}
                              alt={item.name}
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              title="Remove item from combo"
                              onClick={() =>
                                handleRemoveItemFromCombo(
                                  combo.combo_id,
                                  item.id
                                )
                              }
                              className="absolute right-1.5 top-1.5 rounded-full bg-black/75 p-1 text-zinc-300 hover:text-red-400"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="p-2.5">
                            <p className="text-[10px] font-bold uppercase text-[#B4FF00]">
                              {item.category_name}
                            </p>
                            <p className="truncate text-xs font-bold text-white">
                              {item.name}
                            </p>
                            <p className="truncate text-[11px] text-zinc-400">
                              {item.main_colour}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSwapItem(combo, item.id)}
                          className="flex items-center justify-center gap-1 border-t border-white/10 py-1.5 text-[11px] font-semibold text-zinc-300 hover:bg-white/[0.05] hover:text-[#B4FF00]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Replace
                        </button>
                      </div>
                    ))}
                  </div>

                  <p className="text-sm text-zinc-200 leading-relaxed">
                    {combo.explanation}
                  </p>

                  {/* Accessory Recommendations & Optional Shopping Notices */}
                  <div className="grid gap-3 md:grid-cols-2">
                    {combo.accessory_recommendations.map((acc, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-white/10 bg-[#0A0A0D] p-3 text-xs"
                      >
                        <div className="flex items-center gap-1.5 font-bold text-[#B4FF00]">
                          <Gem className="h-3.5 w-3.5" />
                          {acc.name}
                        </div>
                        <p className="mt-1 text-zinc-400">{acc.why}</p>
                      </div>
                    ))}
                  </div>

                  {combo.optional_shopping_suggestions.length > 0 && (
                    <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100 space-y-1">
                      {combo.optional_shopping_suggestions.map((msg, idx) => (
                        <p key={idx}>• {msg}</p>
                      ))}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-4">
                    <button
                      type="button"
                      disabled={isBusy || combo.items.length === 0}
                      onClick={() => handleSaveCombo(combo)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-bold text-white hover:bg-white/[0.1]"
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      Save Outfit
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || combo.items.length === 0}
                      onClick={() => handleSendToDripCheck(combo)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#B4FF00] px-4 py-2.5 text-xs font-bold text-black hover:bg-[#c8ff3d]"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Send to Drip Check
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Saved Outfits */}
        <section className="space-y-4 border-t border-white/10 pt-6">
          <h2 className="font-display text-xl font-bold">
            Saved Fit Roulette Outfits ({savedOutfits.length})
          </h2>
          {savedOutfits.length === 0 ? (
            <p className="text-xs text-zinc-400">
              Save any Fit Roulette combination to revisit it later.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {savedOutfits.map((saved) => (
                <div
                  key={saved.id}
                  className="rounded-2xl border border-white/10 bg-[#121216] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-white">
                        {saved.title}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {saved.occasion} · {saved.aesthetic}
                        {saved.estimated_drip_score
                          ? ` · Score ${saved.estimated_drip_score.toFixed(1)}`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(saved.id)}
                      className="rounded-lg p-1.5 text-zinc-400 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {saved.items.map((item) => (
                      <div
                        key={item.id}
                        className="w-20 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0D]"
                      >
                        <img
                          src={resolveMediaUrl(item.image_url)}
                          alt={item.name}
                          className="aspect-square w-full object-cover"
                        />
                        <p className="truncate p-1 text-[10px] text-zinc-300">
                          {item.name}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
