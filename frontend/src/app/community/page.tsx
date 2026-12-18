"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Flame,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Swords,
  X,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { CommunityPostCard } from "@/components/CommunityPostCard";
import { DripDuelsSection } from "@/components/DripDuelsSection";
import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import { AESTHETICS, OCCASIONS } from "@/lib/constants";
import type { CommunityPost, DripCheckSummary, UserMe } from "@/lib/types";

export default function CommunityPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [user, setUser] = useState<UserMe | null>(null);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"all" | "saved" | "duels">("all");
  const [occasionFilter, setOccasionFilter] = useState<string>("");
  const [aestheticFilter, setAestheticFilter] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  // Composer Modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [myChecks, setMyChecks] = useState<DripCheckSummary[]>([]);
  const [selectedCheckId, setSelectedCheckId] = useState<string>("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [postOccasion, setPostOccasion] = useState<string>(OCCASIONS[0]);
  const [postAesthetic, setPostAesthetic] = useState<string>(AESTHETICS[0]);
  const [caption, setCaption] = useState("");
  const [showDripScore, setShowDripScore] = useState(true);
  const [publishing, setPublishing] = useState(false);

  async function loadFeed(
    nextTab: "all" | "saved" | "duels" = tab,
    occ: string = occasionFilter,
    aes: string = aestheticFilter
  ) {
    if (nextTab === "duels") return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.listCommunityPosts({
        saved_only: nextTab === "saved",
        occasion: occ || undefined,
        aesthetic: aes || undefined,
        limit: 30,
      });
      setPosts(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load community feed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = getStoredToken();
    if (token) {
      api
        .getMe()
        .then((me) => setUser(me))
        .catch(() => setUser(null));
    }
    loadFeed("all", "", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openComposer() {
    if (!getStoredToken()) {
      router.push("/auth?mode=login");
      return;
    }
    setComposerOpen(true);
    try {
      const checks = await api.listDripChecks({ limit: 12 });
      setMyChecks(checks.items);
    } catch {
      setMyChecks([]);
    }
  }

  function handleSelectCheck(check: DripCheckSummary) {
    setSelectedCheckId(check.id);
    setUploadFile(null);
    setPreviewUrl(resolveMediaUrl(check.image_url));
    setPostOccasion(check.occasion);
    setPostAesthetic(check.aesthetic);
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile && !selectedCheckId) {
      setError("Choose a photo or select a previous Drip Check to publish.");
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const created = await api.createCommunityPost({
        file: uploadFile,
        drip_check_id: selectedCheckId || null,
        occasion: postOccasion,
        aesthetic: postAesthetic,
        caption,
        show_drip_score: showDripScore,
      });
      setPosts((prev) => [created, ...prev]);
      setComposerOpen(false);
      setCaption("");
      setUploadFile(null);
      setSelectedCheckId("");
      setPreviewUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B4FF00]">
              <Flame className="h-3.5 w-3.5" />
              Phase 3 · Community Feed & Voting
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Community
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Share your fits, vote Fire or Needs Work constructively, and discover
              real Gen-Z style rotations.
            </p>
          </div>

          <button
            type="button"
            onClick={openComposer}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#B4FF00] px-5 py-3 text-xs font-bold text-black hover:bg-[#c8ff3d] transition-colors"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Post Your Fit
          </button>
        </div>

        {/* Feed Tabs & Filters */}
        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#121216] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTab("all");
                loadFeed("all", occasionFilter, aestheticFilter);
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                tab === "all"
                  ? "bg-[#B4FF00] text-black"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              All Fits
            </button>
            {user && (
              <button
                type="button"
                onClick={() => {
                  setTab("saved");
                  loadFeed("saved", occasionFilter, aestheticFilter);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  tab === "saved"
                    ? "bg-[#B4FF00] text-black"
                    : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                Saved
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab("duels")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                tab === "duels"
                  ? "bg-[#B4FF00] text-black"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <Swords className="h-3.5 w-3.5" />
              Drip Duels
            </button>
          </div>

          {tab !== "duels" && (
            <div className="flex flex-wrap gap-2">
              <select
                value={occasionFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setOccasionFilter(val);
                  loadFeed(tab, val, aestheticFilter);
                }}
                className="rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
              >
                <option value="">All Occasions</option>
                {OCCASIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {occ}
                  </option>
                ))}
              </select>

              <select
                value={aestheticFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setAestheticFilter(val);
                  loadFeed(tab, occasionFilter, val);
                }}
                className="rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
              >
                <option value="">All Aesthetics</option>
                {AESTHETICS.map((aes) => (
                  <option key={aes} value={aes}>
                    {aes}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {tab === "duels" ? (
          <DripDuelsSection currentUserId={user?.id} />
        ) : (
          <>
        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {/* Posts Grid */}
        {loading ? (
          <div className="py-16 text-center text-sm text-zinc-400">
            Loading community outfits...
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-[#101014] p-10 text-center space-y-3">
            <p className="font-display text-lg font-bold text-white">
              {tab === "saved" ? "No saved community outfits yet" : "No outfits posted yet"}
            </p>
            <p className="text-xs text-zinc-400">
              Be the first to drop a fit into the feed and get Fire or structured
              feedback from the community.
            </p>
            <button
              type="button"
              onClick={openComposer}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-4 py-2.5 text-xs font-bold text-black"
            >
              <Plus className="h-4 w-4" />
              Publish First Fit
            </button>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <CommunityPostCard
                key={post.id}
                post={post}
                currentUserId={user?.id}
                onUpdated={(updated) =>
                  setPosts((prev) =>
                    prev.map((p) => (p.id === updated.id ? updated : p))
                  )
                }
                onDeleted={(postId) =>
                  setPosts((prev) => prev.filter((p) => p.id !== postId))
                }
                onBlockedUser={(uname) =>
                  setPosts((prev) =>
                    prev.filter((p) => p.author.username !== uname)
                  )
                }
              />
            ))}
          </div>
        )}
          </>
        )}

        {/* Publish Post Modal */}
        {composerOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto">
            <form
              onSubmit={handlePublish}
              className="w-full max-w-xl rounded-3xl border border-white/15 bg-[#121216] p-6 space-y-5 my-auto"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold">
                  Publish Outfit to Community
                </h2>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="rounded-lg p-1 text-zinc-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Photo or Drip Check selector */}
              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setUploadFile(f);
                      setSelectedCheckId("");
                      setPreviewUrl(URL.createObjectURL(f));
                    }
                  }}
                />

                {previewUrl ? (
                  <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[#0A0A0D] p-3">
                    <img
                      src={previewUrl}
                      alt="Selected fit"
                      className="h-24 w-20 rounded-xl object-cover"
                    />
                    <div className="flex-1 space-y-2">
                      <p className="text-xs font-semibold text-white">
                        {selectedCheckId
                          ? "Using saved Drip Check fit"
                          : uploadFile?.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-white/[0.06]"
                      >
                        Upload Different Photo
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 bg-[#0A0A0D] py-6 text-xs font-semibold text-zinc-300 hover:border-[#B4FF00]/60"
                  >
                    <ImagePlus className="h-4 w-4 text-[#B4FF00]" />
                    Upload Outfit Photo
                  </button>
                )}

                {myChecks.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Or publish from your Drip Checks
                    </p>
                    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                      {myChecks.map((chk) => (
                        <button
                          key={chk.id}
                          type="button"
                          onClick={() => handleSelectCheck(chk)}
                          className={`w-16 shrink-0 overflow-hidden rounded-xl border transition-all ${
                            selectedCheckId === chk.id
                              ? "border-[#B4FF00] ring-2 ring-[#B4FF00]/40"
                              : "border-white/10"
                          }`}
                        >
                          <img
                            src={resolveMediaUrl(chk.image_url)}
                            alt={chk.occasion}
                            className="aspect-[3/4] w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Occasion
                  </label>
                  <select
                    value={postOccasion}
                    onChange={(e) => setPostOccasion(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-sm text-white"
                  >
                    {OCCASIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Aesthetic
                  </label>
                  <select
                    value={postAesthetic}
                    onChange={(e) => setPostAesthetic(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-sm text-white"
                  >
                    {AESTHETICS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Caption
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Drop styling notes, thrifted finds, or occasion context..."
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-sm text-white placeholder:text-zinc-500"
                />
              </div>

              {selectedCheckId && (
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showDripScore}
                    onChange={(e) => setShowDripScore(e.target.checked)}
                    className="h-4 w-4 accent-[#B4FF00]"
                  />
                  <Sparkles className="h-3.5 w-3.5 text-[#B4FF00]" />
                  Display my AI Drip Score badge on this post
                </label>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={publishing}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-5 py-2.5 text-xs font-bold text-black hover:bg-[#c8ff3d] disabled:opacity-60"
                >
                  {publishing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {publishing ? "Publishing..." : "Publish Fit"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
