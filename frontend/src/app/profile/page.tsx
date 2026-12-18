"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  Lock,
  LogOut,
  Save,
  Trash2,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import { AESTHETICS } from "@/lib/constants";
import type {
  BlockedUser,
  CommunityPost,
  DripCheckSummary,
  MonetizationOverview,
  UserMe,
} from "@/lib/types";

export default function ProfilePage() {
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [user, setUser] = useState<UserMe | null>(null);
  const [savedFits, setSavedFits] = useState<DripCheckSummary[]>([]);
  const [publishedPosts, setPublishedPosts] = useState<CommunityPost[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [monetization, setMonetization] = useState<MonetizationOverview | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [preferredAesthetics, setPreferredAesthetics] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/auth?mode=login");
      return;
    }
    Promise.all([
      api.getMe(),
      api.listDripChecks({ saved_only: true, limit: 24 }),
      api.listBlockedUsers(),
      api.getMonetizationOverview(),
    ])
      .then(async ([me, list, blocked, mon]) => {
        setUser(me);
        setDisplayName(me.profile.display_name);
        setBio(me.profile.bio);
        setIsPrivate(me.profile.is_private);
        setPreferredAesthetics(me.profile.preferred_aesthetics || []);
        setSavedFits(list.items);
        setBlockedUsers(blocked);
        setMonetization(mon);
        try {
          const pub = await api.listCommunityPosts({ username: me.username, limit: 24 });
          setPublishedPosts(pub.items);
        } catch {
          setPublishedPosts([]);
        }
      })
      .catch(() => router.replace("/auth?mode=login"))
      .finally(() => setLoading(false));
  }, [router]);

  function toggleAesthetic(style: string) {
    setPreferredAesthetics((prev) =>
      prev.includes(style) ? prev.filter((item) => item !== style) : [...prev, style]
    );
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await api.updateProfile({
        display_name: displayName,
        bio,
        is_private: isPrivate,
        preferred_aesthetics: preferredAesthetics,
      });
      setUser(updated);
      setMessage("Profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setMessage(null);
    try {
      const updated = await api.uploadAvatar(file);
      setUser(updated);
      setMessage("Profile photo updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload avatar.");
    }
  }

  async function handleLogout() {
    await api.logout();
    router.push("/auth?mode=login");
  }

  async function handleDeleteAccount() {
    setSaving(true);
    try {
      await api.deleteAccount();
      router.push("/auth");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete account.");
      setSaving(false);
    }
  }

  if (loading || !user) {
    return (
      <AppShell>
        <div className="py-16 text-center text-sm text-zinc-400">
          Loading your profile...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell user={user}>
      <div className="space-y-8">
        {/* Header Card */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-[#121216] p-6">
          <div className="flex items-center gap-4">
            <div className="relative">
              {user.profile.avatar_url ? (
                <img
                  src={resolveMediaUrl(user.profile.avatar_url)}
                  alt={user.profile.display_name}
                  className="h-20 w-20 rounded-2xl object-cover border border-white/15"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#B4FF00]/15 font-display text-3xl font-bold text-[#B4FF00] border border-[#B4FF00]/30">
                  {user.profile.display_name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-xl bg-[#B4FF00] text-black shadow-lg hover:bg-[#c8ff3d]"
                title="Upload profile photo"
              >
                <Camera className="h-4 w-4" />
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleAvatarChange}
              />
            </div>

            <div>
              <h1 className="font-display text-2xl font-bold">
                {user.profile.display_name}
              </h1>
              <p className="text-sm text-zinc-400">
                @{user.username} · {user.email}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {user.profile.preferred_aesthetics.map((style) => (
                  <span
                    key={style}
                    className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-zinc-200"
                  >
                    {style}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/[0.1] transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Log Out
          </button>
        </div>

        {message && (
          <div className="rounded-2xl border border-[#B4FF00]/30 bg-[#B4FF00]/10 px-4 py-3 text-xs font-medium text-[#E8FFAD]">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {/* Edit Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-3xl border border-white/10 bg-[#121216] p-6 space-y-5"
        >
          <h2 className="font-display text-lg font-bold">Profile & Privacy</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Display Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-2.5 text-sm text-white focus:border-[#B4FF00] focus:outline-none"
              />
            </div>

            <div className="flex items-end">
              <label className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-2.5 cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <Lock className="h-4 w-4 text-[#B4FF00]" />
                  Private Profile
                </span>
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="h-4 w-4 accent-[#B4FF00]"
                />
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Bio
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell the community your go-to silhouettes and vibe..."
              className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-zinc-300">
              Preferred Aesthetics
            </p>
            <div className="flex flex-wrap gap-2">
              {AESTHETICS.map((style) => {
                const active = preferredAesthetics.includes(style);
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() => toggleAesthetic(style)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#B4FF00] text-black"
                        : "border border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                    {style}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#B4FF00] px-5 py-3 text-xs font-bold text-black hover:bg-[#c8ff3d] disabled:opacity-60 transition-colors"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Profile Changes"}
          </button>
        </form>

        {/* Saved Drip Checks */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">
              Saved Drip Checks ({savedFits.length})
            </h2>
            <Link
              href="/drip-check"
              className="text-xs font-semibold text-[#B4FF00] hover:underline"
            >
              Run New Check
            </Link>
          </div>

          {savedFits.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#101014] p-6 text-center text-xs text-zinc-400">
              No saved Drip Checks yet.
            </div>
          ) : (
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
              {savedFits.map((fit) => (
                <Link
                  key={fit.id}
                  href={`/drip-check/${fit.id}`}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#121216] hover:border-[#B4FF00]/50 transition-colors"
                >
                  <div className="relative aspect-[3/4] bg-black">
                    <img
                      src={resolveMediaUrl(fit.image_url)}
                      alt={fit.occasion}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute right-2 top-2 rounded-full bg-black/80 px-2.5 py-0.5 font-display text-xs font-bold text-[#B4FF00]">
                      {fit.overall_score.toFixed(1)}
                    </span>
                  </div>
                  <div className="p-3">
                    <p className="truncate text-xs font-bold text-white">
                      {fit.occasion}
                    </p>
                    <p className="truncate text-[11px] text-zinc-400">
                      {fit.aesthetic}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Published Community Fits */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">
              Published Community Outfits ({publishedPosts.length})
            </h2>
            <Link
              href="/community"
              className="text-xs font-semibold text-[#B4FF00] hover:underline"
            >
              Open Community
            </Link>
          </div>
          {publishedPosts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#101014] p-6 text-center text-xs text-zinc-400">
              No community posts published yet.
            </div>
          ) : (
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
              {publishedPosts.map((post) => (
                <Link
                  key={post.id}
                  href={`/community/${post.id}`}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#121216] hover:border-[#B4FF00]/50 transition-colors"
                >
                  <div className="relative aspect-[3/4] bg-black">
                    <img
                      src={resolveMediaUrl(post.image_url)}
                      alt={post.occasion}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute right-2 top-2 rounded-full bg-black/80 px-2.5 py-0.5 text-[11px] font-bold text-[#B4FF00]">
                      🔥 {post.fire_count} · ♥ {post.likes_count}
                    </span>
                  </div>
                  <div className="p-3">
                    <p className="truncate text-xs font-bold text-white">
                      {post.occasion}
                    </p>
                    <p className="truncate text-[11px] text-zinc-400">
                      {post.aesthetic}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Blocked Users */}
        {blockedUsers.length > 0 && (
          <section className="rounded-3xl border border-white/10 bg-[#121216] p-6 space-y-3">
            <h2 className="font-display text-sm font-bold text-zinc-200">
              Blocked Users ({blockedUsers.length})
            </h2>
            <div className="space-y-2">
              {blockedUsers.map((blk) => (
                <div
                  key={blk.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-2.5"
                >
                  <span className="text-xs font-semibold text-white">
                    {blk.display_name}{" "}
                    <span className="text-zinc-400">@{blk.username}</span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.unblockUser(blk.username);
                      setBlockedUsers((prev) =>
                        prev.filter((u) => u.id !== blk.id)
                      );
                    }}
                    className="rounded-lg border border-white/15 px-3 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/[0.08]"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Membership & Monetization Architecture */}
        {monetization && (
          <section className="rounded-3xl border border-white/10 bg-[#121216] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold">
                  Plan & Future Capabilities
                </h2>
                <p className="text-xs text-zinc-400">
                  Current Tier:{" "}
                  <span className="font-bold uppercase text-[#B4FF00]">
                    {monetization.current_tier}
                  </span>{" "}
                  · Stylist Chat used today:{" "}
                  {monetization.chat_messages_used_today} /{" "}
                  {monetization.chat_daily_limit_free}
                </p>
              </div>
              <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-200">
                Payment Integration Not Configured
              </span>
            </div>

            <p className="text-xs leading-relaxed text-zinc-400">
              {monetization.notice}
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              {monetization.features.map((feat) => (
                <div
                  key={feat.key}
                  className="rounded-2xl border border-white/10 bg-[#0A0A0D] p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-white">{feat.title}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        feat.available_now
                          ? "bg-[#B4FF00]/15 text-[#B4FF00]"
                          : "bg-white/[0.07] text-zinc-400"
                      }`}
                    >
                      {feat.available_now
                        ? "Active"
                        : "Requires Payment Integration"}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    {feat.description}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Danger Zone: Account Deletion */}
        <div className="rounded-3xl border border-red-500/20 bg-red-500/5 p-6">
          <h3 className="font-display text-sm font-bold text-red-300">
            Delete Account
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            Permanently deletes your profile, Drip Check history, and uploaded
            outfit photos.
          </p>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete My Account
            </button>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteAccount}
                className="rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white hover:bg-red-600"
              >
                Yes, Permanently Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-300"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
