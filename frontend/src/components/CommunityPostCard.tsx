"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  Bookmark,
  Flag,
  Flame,
  Heart,
  MoreHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";

import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import { NEEDS_WORK_REASONS, REPORT_REASONS } from "@/lib/constants";
import type { CommunityPost } from "@/lib/types";

interface CommunityPostCardProps {
  post: CommunityPost;
  currentUserId?: string | null;
  onUpdated: (updated: CommunityPost) => void;
  onDeleted?: (postId: string) => void;
  onBlockedUser?: (username: string) => void;
  detailed?: boolean;
}

export function CommunityPostCard({
  post,
  currentUserId,
  onUpdated,
  onDeleted,
  onBlockedUser,
  detailed = false,
}: CommunityPostCardProps) {
  const router = useRouter();
  const isOwner = Boolean(currentUserId && currentUserId === post.author.id);

  const [menuOpen, setMenuOpen] = useState(false);
  const [needsWorkOpen, setNeedsWorkOpen] = useState(false);
  const [selectedReasons, setSelectedReasons] = useState<string[]>(
    post.viewer_vote_reasons || []
  );
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  function requireAuth(): boolean {
    if (!getStoredToken()) {
      router.push("/auth?mode=login");
      return false;
    }
    return true;
  }

  async function handleLike() {
    if (!requireAuth()) return;
    setBusy(true);
    try {
      const updated = await api.toggleLikePost(post.id);
      onUpdated(updated);
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    if (!requireAuth()) return;
    setBusy(true);
    try {
      const updated = await api.toggleSavePost(post.id);
      onUpdated(updated);
    } finally {
      setBusy(false);
    }
  }

  async function handleVoteFire() {
    if (!requireAuth()) return;
    setBusy(true);
    setNeedsWorkOpen(false);
    try {
      const updated =
        post.viewer_vote === "fire"
          ? await api.removeVoteOnPost(post.id)
          : await api.voteOnPost(post.id, { vote_type: "fire", reasons: [] });
      onUpdated(updated);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitNeedsWork() {
    if (!requireAuth()) return;
    setBusy(true);
    try {
      const updated = await api.voteOnPost(post.id, {
        vote_type: "needs_work",
        reasons: selectedReasons,
      });
      onUpdated(updated);
      setNeedsWorkOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveVote() {
    if (!requireAuth()) return;
    setBusy(true);
    try {
      const updated = await api.removeVoteOnPost(post.id);
      onUpdated(updated);
      setNeedsWorkOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!requireAuth()) return;
    setBusy(true);
    try {
      const res = await api.reportPost(post.id, {
        reason: reportReason,
        details: reportDetails,
      });
      setReportOpen(false);
      setMenuOpen(false);
      setFeedback(res.message);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Could not submit report.");
    } finally {
      setBusy(false);
    }
  }

  async function handleBlockUser() {
    if (!requireAuth()) return;
    setBusy(true);
    try {
      await api.blockUser(post.author.username);
      setMenuOpen(false);
      onBlockedUser?.(post.author.username);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await api.deleteCommunityPost(post.id);
      onDeleted?.(post.id);
    } finally {
      setBusy(false);
    }
  }

  const topReasonEntries = Object.entries(post.needs_work_reasons_breakdown || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, detailed ? 5 : 2);

  return (
    <article className="flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#121216]">
      {/* Author Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <Link
          href={`/users/${post.author.username}`}
          className="flex min-w-0 items-center gap-2.5 group"
        >
          {post.author.avatar_url ? (
            <img
              src={resolveMediaUrl(post.author.avatar_url)}
              alt={post.author.display_name}
              className="h-9 w-9 shrink-0 rounded-full object-cover border border-white/15"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#B4FF00]/15 font-display text-xs font-bold text-[#B4FF00]">
              {post.author.display_name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-white group-hover:text-[#B4FF00]">
              {post.author.display_name}
            </p>
            <p className="truncate text-[11px] text-zinc-400">
              @{post.author.username}
            </p>
          </div>
        </Link>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white"
            aria-label="Post actions"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-9 z-20 w-44 rounded-2xl border border-white/15 bg-[#191920] p-1.5 shadow-2xl">
              {isOwner ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDelete}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Post
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!requireAuth()) return;
                      setReportOpen(true);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[0.06]"
                  >
                    <Flag className="h-3.5 w-3.5 text-amber-300" />
                    Report Post
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleBlockUser}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/15"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Block @{post.author.username}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Image-First Outfit Display */}
      <Link
        href={`/community/${post.id}`}
        className="relative block aspect-[3/4] overflow-hidden bg-black"
      >
        <img
          src={resolveMediaUrl(post.image_url)}
          alt={post.caption || `${post.aesthetic} fit`}
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
        />

        {/* Occasion + Aesthetic Pills */}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md">
            {post.occasion}
          </span>
          <span className="rounded-full border border-white/15 bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 backdrop-blur-md">
            {post.aesthetic}
          </span>
        </div>

        {/* Optional AI Drip Score (strictly separated from community reactions) */}
        {post.show_drip_score && post.drip_score !== null && (
          <div
            title="AI Drip Score (separate from community voting)"
            className="absolute right-3 top-3 flex items-center gap-1 rounded-full border border-[#B4FF00]/40 bg-black/85 px-3 py-1 font-display text-xs font-bold text-[#B4FF00] backdrop-blur-md"
          >
            <Sparkles className="h-3 w-3" />
            AI {post.drip_score.toFixed(1)}
          </div>
        )}
      </Link>

      {/* Body & Interactive Reactions */}
      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        {post.caption && (
          <p className="text-sm text-zinc-200 leading-relaxed">{post.caption}</p>
        )}

        {feedback && (
          <div className="rounded-xl border border-[#B4FF00]/30 bg-[#B4FF00]/10 px-3 py-2 text-[11px] text-[#E8FFAD]">
            {feedback}
          </div>
        )}

        {/* Like + Save + Fire / Needs Work Row */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleLike}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                  post.viewer_has_liked
                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                    : "border border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25"
                }`}
              >
                <Heart
                  className={`h-3.5 w-3.5 ${
                    post.viewer_has_liked ? "fill-rose-400 text-rose-400" : ""
                  }`}
                />
                {post.likes_count}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleSave}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  post.viewer_has_saved
                    ? "bg-[#B4FF00]/15 text-[#B4FF00] border border-[#B4FF00]/35"
                    : "border border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25"
                }`}
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${
                    post.viewer_has_saved ? "fill-[#B4FF00]" : ""
                  }`}
                />
                {post.saves_count}
              </button>
            </div>

            {/* Community Voting: Fire vs Needs Work */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleVoteFire}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  post.viewer_vote === "fire"
                    ? "bg-[#B4FF00] text-black"
                    : "border border-white/10 bg-[#0A0A0D] text-zinc-200 hover:border-[#B4FF00]/50"
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                {post.fire_count}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!requireAuth()) return;
                  setSelectedReasons(post.viewer_vote_reasons || []);
                  setNeedsWorkOpen((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  post.viewer_vote === "needs_work"
                    ? "bg-amber-400 text-black"
                    : "border border-white/10 bg-[#0A0A0D] text-zinc-200 hover:border-amber-400/50"
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                {post.needs_work_count}
              </button>
            </div>
          </div>

          {/* Structured Needs Work Picker (No unrestricted free-text criticism) */}
          {needsWorkOpen && (
            <div className="rounded-2xl border border-amber-400/30 bg-[#0A0A0D] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Needs Work — Structured Feedback
                </p>
                <button
                  type="button"
                  onClick={() => setNeedsWorkOpen(false)}
                  className="text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {NEEDS_WORK_REASONS.map((reason) => {
                  const active = selectedReasons.includes(reason);
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() =>
                        setSelectedReasons((prev) =>
                          prev.includes(reason)
                            ? prev.filter((r) => r !== reason)
                            : [...prev, reason]
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? "bg-amber-400 text-black"
                          : "border border-white/10 bg-[#141419] text-zinc-300"
                      }`}
                    >
                      {reason}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                {post.viewer_vote === "needs_work" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRemoveVote}
                    className="text-[11px] font-semibold text-zinc-400 hover:text-white"
                  >
                    Remove vote
                  </button>
                ) : (
                  <span className="text-[10px] text-zinc-500">
                    Optional structured tags
                  </span>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSubmitNeedsWork}
                  className="rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-black"
                >
                  Submit Vote
                </button>
              </div>
            </div>
          )}

          {/* Top Structured Community Feedback Summary */}
          {topReasonEntries.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {topReasonEntries.map(([reason, cnt]) => (
                <span
                  key={reason}
                  className="rounded-lg bg-amber-400/10 px-2 py-0.5 text-[10px] font-medium text-amber-200 border border-amber-400/20"
                >
                  {reason} ({cnt})
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-1 border-t border-white/[0.06]">
            <span>{new Date(post.created_at).toLocaleDateString()}</span>
            {!detailed && (
              <Link
                href={`/community/${post.id}`}
                className="font-semibold text-zinc-300 hover:text-[#B4FF00]"
              >
                View Details →
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121216] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Report Post</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2">
              {REPORT_REASONS.map((r) => (
                <label
                  key={r}
                  className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2.5 text-xs text-zinc-200 cursor-pointer"
                >
                  <input
                    type="radio"
                    name={`report-${post.id}`}
                    checked={reportReason === r}
                    onChange={() => setReportReason(r)}
                    className="accent-[#B4FF00]"
                  />
                  {r}
                </label>
              ))}
            </div>
            <textarea
              rows={2}
              maxLength={400}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Optional context for moderation..."
              className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-black"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </article>
  );
}
