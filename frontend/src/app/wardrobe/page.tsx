"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Check,
  Edit3,
  Info,
  Loader2,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import {
  AESTHETICS,
  FORMALITY_LEVELS,
  WARDROBE_CATEGORIES,
} from "@/lib/constants";
import type { UserMe, WardrobeGapResponse, WardrobeItem } from "@/lib/types";

export default function WardrobePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [user, setUser] = useState<UserMe | null>(null);
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [gaps, setGaps] = useState<WardrobeGapResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"closet" | "gaps">("closet");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit modal state
  const [editingItem, setEditingItem] = useState<WardrobeItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editMainColour, setEditMainColour] = useState("");
  const [editStyle, setEditStyle] = useState("");
  const [editFormality, setEditFormality] = useState("");
  const [editAesthetics, setEditAesthetics] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  async function refreshWardrobe() {
    const [list, gapRes] = await Promise.all([
      api.listWardrobeItems(),
      api.getWardrobeGaps(),
    ]);
    setItems(list.items);
    setGaps(gapRes);
  }

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/auth?mode=login");
      return;
    }

    Promise.all([api.getMe(), api.listWardrobeItems(), api.getWardrobeGaps()])
      .then(([me, list, gapRes]) => {
        setUser(me);
        setItems(list.items);
        setGaps(gapRes);
      })
      .catch(() => router.replace("/auth?mode=login"))
      .finally(() => setLoading(false));
  }, [router]);

  async function handleUploadFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        await api.uploadWardrobeItem(file);
      }
      await refreshWardrobe();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not upload clothing item."
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function openEdit(item: WardrobeItem) {
    setEditingItem(item);
    setEditName(item.name);
    setEditCategory(item.category_name);
    setEditMainColour(item.main_colour);
    setEditStyle(item.style);
    setEditFormality(item.formality);
    setEditAesthetics(item.aesthetic_tags || []);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setSavingEdit(true);
    try {
      await api.updateWardrobeItem(editingItem.id, {
        name: editName,
        category_name: editCategory,
        main_colour: editMainColour,
        style: editStyle,
        formality: editFormality,
        aesthetic_tags: editAesthetics,
      });
      setEditingItem(null);
      await refreshWardrobe();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update item.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(itemId: string) {
    setError(null);
    try {
      await api.deleteWardrobeItem(itemId);
      await refreshWardrobe();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete item.");
    }
  }

  const filteredItems = items.filter((item) => {
    const matchesCat =
      selectedCategory === "All" || item.category_name === selectedCategory;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.main_colour.toLowerCase().includes(q) ||
      item.style.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  if (loading) {
    return (
      <AppShell>
        <div className="py-16 text-center text-sm text-zinc-400">
          Loading your AI Wardrobe...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B4FF00]">
              <Shirt className="h-3.5 w-3.5" />
              Phase 2 · Wardrobe Intelligence
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              AI Wardrobe
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Upload your clothes for automatic category, colour, and aesthetic
              tagging—edit tags anytime.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleUploadFiles(e.target.files)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#B4FF00] px-5 py-3 text-xs font-bold text-black hover:bg-[#c8ff3d] disabled:opacity-60 transition-colors"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Tagging Garment...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                  Add Clothing Items
                </>
              )}
            </button>
            <Link
              href="/fit-roulette"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-xs font-semibold text-white hover:bg-white/[0.08]"
            >
              <Sparkles className="h-4 w-4 text-[#B4FF00]" />
              Open Fit Roulette
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {/* Sub-Tabs: Closet vs Gap Analysis */}
        <div className="flex items-center gap-2 border-b border-white/10 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("closet")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === "closet"
                ? "bg-[#B4FF00] text-black"
                : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
            }`}
          >
            <Shirt className="h-3.5 w-3.5" />
            My Closet ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("gaps")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === "gaps"
                ? "bg-[#B4FF00] text-black"
                : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Wardrobe Gap Analysis
          </button>
        </div>

        {activeTab === "closet" ? (
          <div className="space-y-5">
            {/* Search & Category Filters */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {["All", ...WARDROBE_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selectedCategory === cat
                        ? "bg-white text-black"
                        : "border border-white/10 bg-[#121216] text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search colour, item, style..."
                  className="w-full rounded-xl border border-white/10 bg-[#121216] pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                />
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/15 bg-[#101014] p-10 text-center space-y-3">
                <p className="font-display text-lg font-bold text-white">
                  {items.length === 0
                    ? "Your digital closet is empty"
                    : "No matching items found"}
                </p>
                <p className="mx-auto max-w-md text-xs text-zinc-400">
                  Upload individual photos of your tees, shirts, trousers, cargos,
                  jackets, hoodies, sneakers, and accessories to unlock Fit
                  Roulette & Gap Analysis.
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-4 py-2.5 text-xs font-bold text-black"
                >
                  <Plus className="h-4 w-4" />
                  Upload First Piece
                </button>
              </div>
            ) : (
              <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#121216] transition-colors hover:border-[#B4FF00]/40"
                  >
                    <div>
                      <div className="relative aspect-square bg-black">
                        <img
                          src={resolveMediaUrl(item.image_url)}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-black/80 px-2.5 py-0.5 text-[10px] font-bold text-[#B4FF00] border border-[#B4FF00]/30">
                          {item.category_name}
                        </span>
                      </div>

                      <div className="p-3.5 space-y-1.5">
                        <p className="truncate text-sm font-bold text-white">
                          {item.name}
                        </p>
                        <p className="text-xs text-zinc-400">
                          {item.main_colour}
                          {item.secondary_colours.length > 0
                            ? ` + ${item.secondary_colours.join(", ")}`
                            : ""}{" "}
                          · {item.formality}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {item.aesthetic_tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-300"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-white/10 px-3 py-2">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-300 hover:text-[#B4FF00]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Tags
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Wardrobe Gap Analysis Panel */
          gaps && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-2.5">
                <Info className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
                <span>{gaps.completeness_disclaimer}</span>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-[#121216] p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Estimated Completeness
                  </p>
                  <p className="mt-1 font-display text-4xl font-bold text-[#B4FF00]">
                    {gaps.estimated_completeness_pct}%
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#121216] p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Potential Combinations
                  </p>
                  <p className="mt-1 font-display text-4xl font-bold text-white">
                    {gaps.potential_combinations_count}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#121216] p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Low-Variety Categories
                  </p>
                  <p className="mt-2 text-xs font-semibold text-zinc-200">
                    {gaps.low_variety_categories.length > 0
                      ? gaps.low_variety_categories.join(", ")
                      : "All core categories covered"}
                  </p>
                </div>
              </div>

              {/* Category Coverage Grid */}
              <div className="rounded-3xl border border-white/10 bg-[#121216] p-6 space-y-4">
                <h2 className="font-display text-lg font-bold">
                  Category Coverage
                </h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  {gaps.category_breakdown.map((cat) => (
                    <div
                      key={cat.category_name}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0A0A0D] px-4 py-3"
                    >
                      <div>
                        <p className="text-xs font-bold text-white">
                          {cat.category_name}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          {cat.count} {cat.count === 1 ? "item" : "items"}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          cat.status === "healthy"
                            ? "bg-[#B4FF00]/15 text-[#B4FF00]"
                            : cat.status === "low_variety"
                              ? "bg-amber-400/15 text-amber-300"
                              : "bg-red-500/15 text-red-300"
                        }`}
                      >
                        {cat.status.replace("_", " ")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* High-Impact Suggested Additions */}
              <div className="rounded-3xl border border-white/10 bg-[#121216] p-6 space-y-4">
                <h2 className="font-display text-lg font-bold">
                  Suggested Additions That Unlock More Outfits
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {gaps.suggested_additions.map((add, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-white/10 bg-[#0A0A0D] p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#B4FF00]">
                          {add.category_name} · {add.colour}
                        </span>
                        <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-200">
                          +{add.unlocks_combinations_estimate} combos est.
                        </span>
                      </div>
                      <p className="text-sm font-bold text-white">
                        {add.item_name}
                      </p>
                      <p className="text-xs text-zinc-400">{add.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )
        )}

        {/* Edit Item Tags Modal */}
        {editingItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <form
              onSubmit={handleSaveEdit}
              className="w-full max-w-lg rounded-3xl border border-white/15 bg-[#121216] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">
                  Edit Garment Tags
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-lg p-1 text-zinc-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Item Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Category
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-sm text-white"
                  >
                    {WARDROBE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Main Colour
                  </label>
                  <input
                    type="text"
                    required
                    value={editMainColour}
                    onChange={(e) => setEditMainColour(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Formality
                  </label>
                  <select
                    value={editFormality}
                    onChange={(e) => setEditFormality(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-sm text-white"
                  >
                    {FORMALITY_LEVELS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Style Description
                </label>
                <input
                  type="text"
                  required
                  value={editStyle}
                  onChange={(e) => setEditStyle(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-zinc-300">
                  Aesthetic Tags
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {AESTHETICS.map((aes) => {
                    const active = editAesthetics.includes(aes);
                    return (
                      <button
                        key={aes}
                        type="button"
                        onClick={() =>
                          setEditAesthetics((prev) =>
                            prev.includes(aes)
                              ? prev.filter((x) => x !== aes)
                              : [...prev, aes]
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                          active
                            ? "bg-[#B4FF00] text-black"
                            : "border border-white/10 bg-[#0A0A0D] text-zinc-300"
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {aes}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-xl bg-[#B4FF00] px-5 py-2 text-xs font-bold text-black"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
