"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Award, Ban, Crown, Lock } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { CommunityPostCard } from "@/components/CommunityPostCard";
import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import type { CreatorHighlights, PublicUserProfile, UserMe } from "@/lib/types";

export default function PublicUserProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();

  const [viewer, setViewer] = useState<UserMe | null>(null);
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [highlights, setHighlights] = useState<CreatorHighlights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      if (getStoredToken()) {
        api
          .getMe()
          .then((me) => setViewer(me))
          .catch(() => setViewer(null));
      }
      const data = await api.getPublicUserProfile(params.username);
      setProfile(data);
      try {
        const hl = await api.getCreatorHighlights(params.username);
        setHighlights(hl);
      } catch {
        setHighlights(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "User not found.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.username]);

  async function handleToggleBlock() {
    if (!profile) return;
    if (!getStoredToken()) {
      router.push("/auth?mode=login");
      return;
    }
    if (profile.viewer_has_blocked) {
      await api.unblockUser(profile.username);
    } else {
      await api.blockUser(profile.username);
    }
    await load();
  }

  return (
    <AppShell user={viewer}>
      <div className="space-y-6">
        <Link
          href="/community"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Community
        </Link>

        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-400">
            Loading creator profile...
          </div>
        ) : error || !profile ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-200">
            {error || "Profile unavailable."}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-[#121216] p-6">
              <div className="flex items-center gap-4">
                {profile.avatar_url ? (
                  <img
                    src={resolveMediaUrl(profile.avatar_url)}
                    alt={profile.display_name}
                    className="h-20 w-20 rounded-2xl object-cover border border-white/15"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#B4FF00]/15 font-display text-3xl font-bold text-[#B4FF00]">
                    {profile.display_name.slice(0, 1).toUpperCase()}
                  </div>
                )}

                <div>
                  <h1 className="font-display text-2xl font-bold">
                    {profile.display_name}
                  </h1>
                  <p className="text-xs text-zinc-400">@{profile.username}</p>
                  {profile.bio && (
                    <p className="mt-2 max-w-lg text-sm text-zinc-200">
                      {profile.bio}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                    <span>
                      <strong className="text-white">
                        {profile.published_outfits_count}
                      </strong>{" "}
                      Fits
                    </span>
                    <span>
                      <strong className="text-[#B4FF00]">
                        {profile.received_likes_count}
                      </strong>{" "}
                      Likes
                    </span>
                    {highlights?.weekly_rank && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#B4FF00]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#B4FF00]">
                        <Crown className="h-3 w-3" />
                        Weekly #{highlights.weekly_rank}
                      </span>
                    )}
                    {highlights?.all_time_rank && (
                      <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-200">
                        All-Time #{highlights.all_time_rank}
                      </span>
                    )}
                  </div>
                  {highlights && highlights.badges.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {highlights.badges.map((b) => (
                        <span
                          key={b.slug}
                          title={b.description}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#B4FF00]/25 bg-[#B4FF00]/10 px-2.5 py-1 text-[11px] font-semibold text-[#B4FF00]"
                        >
                          <Award className="h-3 w-3" />
                          {b.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {viewer?.id !== profile.id && (
                <button
                  type="button"
                  onClick={handleToggleBlock}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold ${
                    profile.viewer_has_blocked
                      ? "bg-white text-black"
                      : "border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                  }`}
                >
                  <Ban className="h-3.5 w-3.5" />
                  {profile.viewer_has_blocked ? "Unblock User" : "Block User"}
                </button>
              )}
            </div>

            {profile.is_private && viewer?.id !== profile.id ? (
              <div className="rounded-3xl border border-white/10 bg-[#121216] p-8 text-center text-sm text-zinc-400 flex flex-col items-center gap-2">
                <Lock className="h-5 w-5 text-zinc-400" />
                This profile is set to private.
              </div>
            ) : profile.viewer_has_blocked ? (
              <div className="rounded-3xl border border-white/10 bg-[#121216] p-8 text-center text-sm text-zinc-400">
                You have blocked @{profile.username}. Unblock to see their posts.
              </div>
            ) : profile.posts.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/15 bg-[#101014] p-8 text-center text-xs text-zinc-400">
                No published outfits yet.
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {profile.posts.map((post) => (
                  <CommunityPostCard
                    key={post.id}
                    post={post}
                    currentUserId={viewer?.id}
                    onUpdated={(updated) =>
                      setProfile((prev) =>
                        prev
                          ? {
                              ...prev,
                              posts: prev.posts.map((p) =>
                                p.id === updated.id ? updated : p
                              ),
                            }
                          : prev
                      )
                    }
                    onDeleted={(pid) =>
                      setProfile((prev) =>
                        prev
                          ? {
                              ...prev,
                              posts: prev.posts.filter((p) => p.id !== pid),
                            }
                          : prev
                      )
                    }
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
