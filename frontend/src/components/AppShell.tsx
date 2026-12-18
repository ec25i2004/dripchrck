"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Crown,
  Dices,
  Flame,
  Home,
  LogIn,
  MessageSquareText,
  Shirt,
  Sparkles,
  User as UserIcon,
} from "lucide-react";

import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import { NAV_ITEMS } from "@/lib/constants";
import type { NotificationItem, UserMe } from "@/lib/types";

const ICON_MAP = {
  home: Home,
  "drip-check": Sparkles,
  "fit-roulette": Dices,
  wardrobe: Shirt,
  community: Flame,
  dripfluencer: Crown,
  profile: UserIcon,
} as const;

function formatNotificationText(note: NotificationItem): string {
  const p = note.payload || {};
  const actor = String(p.actor_username || "Someone");
  switch (note.kind) {
    case "post_liked":
      return `@${actor} liked your ${String(p.occasion || "fit")} post.`;
    case "post_voted":
      return `@${actor} voted ${p.vote_type === "fire" ? "Fire 🔥" : "Needs Work ⚡"} on your post.`;
    case "duel_voted":
      return `@${actor} voted Fit ${String(p.choice || "")} in "${String(p.title || "Drip Duel")}".`;
    case "badge_earned":
      return `Achievement unlocked: ${String(p.name || "Badge")}!`;
    default:
      return "New DripCheck activity.";
  }
}

interface AppShellProps {
  children: React.ReactNode;
  user?: UserMe | null;
}

export function AppShell({ children, user: initialUser }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserMe | null>(initialUser ?? null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [bellOpen, setBellOpen] = useState(false);

  useEffect(() => {
    const token = getStoredToken();
    if (token) {
      api
        .listNotifications()
        .then((res) => {
          setNotifications(res.items);
          setUnreadCount(res.unread_count);
        })
        .catch(() => {
          setNotifications([]);
          setUnreadCount(0);
        });
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }

    if (initialUser !== undefined) {
      setUser(initialUser);
      return;
    }
    if (!token) {
      setUser(null);
      return;
    }
    api
      .getMe()
      .then((me) => setUser(me))
      .catch(() => setUser(null));
  }, [initialUser, pathname]);

  async function handleMarkAllRead() {
    await api.markAllNotificationsRead();
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  return (
    <div className="min-h-screen bg-[#060608] text-white md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-68 md:shrink-0 md:flex-col md:border-r md:border-white/10 md:bg-[#0B0B0E] md:px-4 md:py-6 md:sticky md:top-0 md:h-screen">
        <Link href="/" className="group flex items-center gap-3 px-3 pb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#B4FF00] text-black shadow-[0_0_24px_rgba(180,255,0,0.3)] transition-transform group-hover:scale-105">
            <Sparkles className="h-5 w-5 stroke-[2.4]" />
          </div>
          <div>
            <div className="font-display text-xl font-bold tracking-tight">
              Drip<span className="text-[#B4FF00]">Check</span>
            </div>
            <p className="text-[11px] text-zinc-400">Does this fit actually go hard?</p>
          </div>
        </Link>

        <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1">
          {NAV_ITEMS.map((item) => {
            const Icon = ICON_MAP[item.key];
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

            return (
              <Link
                key={item.key}
                href={item.href}
                className={`flex items-center justify-between rounded-2xl px-3.5 py-3 text-sm font-medium transition-all ${
                  active
                    ? "bg-[#B4FF00] text-black font-semibold shadow-[0_0_20px_rgba(180,255,0,0.18)]"
                    : "text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${active ? "stroke-[2.4]" : "stroke-[1.9]"}`} />
                  {item.label}
                </span>
              </Link>
            );
          })}

          <div className="pt-3 border-t border-white/10 space-y-1.5">
            <Link
              href="/stylist"
              className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition-all ${
                pathname.startsWith("/stylist")
                  ? "bg-white text-black"
                  : "border border-white/10 bg-[#141419] text-zinc-200 hover:border-[#B4FF00]/40"
              }`}
            >
              <MessageSquareText className="h-4 w-4 text-[#B4FF00]" />
              AI Stylist Chat
            </Link>

            {user && (
              <button
                type="button"
                onClick={() => setBellOpen((prev) => !prev)}
                className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-[#141419] px-3.5 py-2.5 text-xs font-semibold text-zinc-200 hover:border-[#B4FF00]/40"
              >
                <span className="flex items-center gap-2.5">
                  <Bell className="h-4 w-4 text-[#B4FF00]" />
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#B4FF00] px-2 py-0.5 text-[10px] font-bold text-black">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </nav>

        <div className="mt-4 border-t border-white/10 pt-4">
          {user ? (
            <Link
              href="/profile"
              className="flex items-center gap-3 rounded-2xl bg-[#141419] p-3 border border-white/10 hover:border-[#B4FF00]/40 transition-colors"
            >
              {user.profile.avatar_url ? (
                <img
                  src={resolveMediaUrl(user.profile.avatar_url)}
                  alt={user.profile.display_name}
                  className="h-10 w-10 rounded-full object-cover border border-white/15"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#B4FF00]/15 text-[#B4FF00] font-display font-bold">
                  {user.profile.display_name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  {user.profile.display_name}
                </p>
                <p className="truncate text-xs text-zinc-400">@{user.username}</p>
              </div>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => router.push("/auth")}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white/[0.08] px-4 py-3 text-sm font-semibold text-white hover:bg-[#B4FF00] hover:text-black transition-colors"
            >
              <LogIn className="h-4 w-4" />
              Sign In / Join
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#060608]/90 px-4 py-3 backdrop-blur-xl md:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#B4FF00] text-black">
            <Sparkles className="h-4 w-4 stroke-[2.5]" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight">
            Drip<span className="text-[#B4FF00]">Check</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href="/stylist"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-[#141419] text-[#B4FF00]"
            title="AI Stylist Chat"
          >
            <MessageSquareText className="h-4 w-4" />
          </Link>
          {user && (
            <button
              type="button"
              onClick={() => setBellOpen((prev) => !prev)}
              className="relative flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-[#141419] text-white"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#B4FF00] text-[9px] font-bold text-black">
                  {unreadCount}
                </span>
              )}
            </button>
          )}
          {user ? (
            <Link
              href="/profile"
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-[#141419] px-2.5 py-1 text-xs font-medium"
            >
              <span className="h-2 w-2 rounded-full bg-[#B4FF00]" />
              <span className="max-w-[90px] truncate">@{user.username}</span>
            </Link>
          ) : (
            <Link
              href="/auth"
              className="rounded-full bg-[#B4FF00] px-3.5 py-1.5 text-xs font-bold text-black"
            >
              Sign In
            </Link>
          )}
        </div>
      </header>

      {/* Notifications Popover */}
      {bellOpen && user && (
        <div className="fixed right-4 top-14 z-50 w-80 rounded-3xl border border-white/15 bg-[#121216] p-4 shadow-2xl md:left-72 md:top-16">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <span className="font-display text-sm font-bold">Notifications</span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-[11px] font-semibold text-[#B4FF00] hover:underline"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setBellOpen(false)}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Close
              </button>
            </div>
          </div>
          <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                No notifications yet.
              </p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={async () => {
                    if (!n.is_read) {
                      await api.markNotificationRead(n.id);
                      setUnreadCount((c) => Math.max(0, c - 1));
                      setNotifications((prev) =>
                        prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x))
                      );
                    }
                  }}
                  className={`w-full rounded-xl p-2.5 text-left text-xs transition-colors ${
                    n.is_read
                      ? "bg-[#0A0A0D] text-zinc-400"
                      : "bg-[#B4FF00]/10 text-white border border-[#B4FF00]/30"
                  }`}
                >
                  <p>{formatNotificationText(n)}</p>
                  <p className="mt-1 text-[10px] text-zinc-500">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-10">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 md:px-8 md:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (All 7 Primary Nav Items) */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-[#0B0B0E]/95 backdrop-blur-xl md:hidden"
      >
        <div className="grid grid-cols-7 px-1 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = ICON_MAP[item.key];
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

            return (
              <Link
                key={item.key}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors ${
                  active ? "text-[#B4FF00]" : "text-zinc-400 hover:text-white"
                }`}
              >
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                    active ? "bg-[#B4FF00]/15" : ""
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
