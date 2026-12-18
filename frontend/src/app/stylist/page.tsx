"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import { OCCASIONS } from "@/lib/constants";
import type {
  ChatConversation,
  ChatConversationSummary,
  UserMe,
} from "@/lib/types";

const STARTER_PROMPTS = [
  "Which shoes work better?",
  "What jacket should I add?",
  "How do I make this more streetwear?",
  "What should I wear for a date?",
  "Can you create an outfit using my wardrobe?",
];

function StylistChatContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialConvId = searchParams.get("conv");

  const [user, setUser] = useState<UserMe | null>(null);
  const [conversations, setConversations] = useState<ChatConversationSummary[]>([]);
  const [activeConv, setActiveConv] = useState<ChatConversation | null>(null);
  const [occasionContext, setOccasionContext] = useState<string>("Date");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshList(selectId?: string) {
    const list = await api.listChatConversations();
    setConversations(list);
    const targetId = selectId || initialConvId || list[0]?.id;
    if (targetId) {
      const conv = await api.getChatConversation(targetId);
      setActiveConv(conv);
    } else {
      setActiveConv(null);
    }
  }

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/auth?mode=login");
      return;
    }
    Promise.all([api.getMe(), api.listChatConversations()])
      .then(async ([me, list]) => {
        setUser(me);
        setConversations(list);
        const targetId = initialConvId || list[0]?.id;
        if (targetId) {
          const conv = await api.getChatConversation(targetId);
          setActiveConv(conv);
        }
      })
      .catch(() => router.replace("/auth?mode=login"))
      .finally(() => setLoading(false));
  }, [initialConvId, router]);

  async function handleNewConversation() {
    setError(null);
    const created = await api.createChatConversation({
      occasion_context: occasionContext,
    });
    setActiveConv(created);
    await refreshList(created.id);
  }

  async function handleSend(promptText?: string) {
    const content = (promptText ?? input).trim();
    if (!content) return;
    setSending(true);
    setError(null);
    try {
      let convId = activeConv?.id;
      if (!convId) {
        const created = await api.createChatConversation({
          occasion_context: occasionContext,
        });
        convId = created.id;
      }
      const updated = await api.sendChatMessage(convId, content);
      setActiveConv(updated);
      if (!promptText) setInput("");
      const list = await api.listChatConversations();
      setConversations(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteConv(convId: string) {
    await api.deleteChatConversation(convId);
    const list = await api.listChatConversations();
    setConversations(list);
    if (activeConv?.id === convId) {
      if (list[0]) {
        setActiveConv(await api.getChatConversation(list[0].id));
      } else {
        setActiveConv(null);
      }
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="py-16 text-center text-sm text-zinc-400">
          Loading AI Stylist Chat...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B4FF00]">
              <Sparkles className="h-3.5 w-3.5" />
              Phase 5 · Context-Aware AI Stylist
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              AI Stylist Chat
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Ask styling questions grounded in your Wardrobe, preferred
              aesthetics, and Drip Checks.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={occasionContext}
              onChange={(e) => setOccasionContext(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#121216] px-3 py-2.5 text-xs text-white"
            >
              {OCCASIONS.map((o) => (
                <option key={o} value={o}>
                  Occasion: {o}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleNewConversation}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-4 py-2.5 text-xs font-bold text-black hover:bg-[#c8ff3d]"
            >
              <MessageSquarePlus className="h-4 w-4" />
              New Chat
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Conversations History */}
          <div className="space-y-2 rounded-3xl border border-white/10 bg-[#121216] p-4 lg:col-span-4">
            <p className="px-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
              Saved Conversations ({conversations.length})
            </p>
            {conversations.length === 0 ? (
              <p className="px-2 py-4 text-xs text-zinc-500">
                Start a conversation or tap a starter prompt.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                {conversations.map((c) => {
                  const active = activeConv?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 transition-colors ${
                        active
                          ? "bg-[#B4FF00]/15 border border-[#B4FF00]/40"
                          : "bg-[#0A0A0D] border border-white/5 hover:border-white/20"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={async () =>
                          setActiveConv(await api.getChatConversation(c.id))
                        }
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-bold text-white">
                          {c.title}
                        </p>
                        <p className="truncate text-[11px] text-zinc-400">
                          {c.occasion_context || "General"} · {c.message_count}{" "}
                          msgs
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteConv(c.id)}
                        className="rounded-lg p-1 text-zinc-500 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Chat Thread */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-[#121216] p-5 lg:col-span-8 min-h-[520px]">
            <div className="space-y-4 overflow-y-auto pr-1 max-h-[420px]">
              {!activeConv || activeConv.messages.length === 0 ? (
                <div className="space-y-4 py-6 text-center">
                  <Sparkles className="mx-auto h-7 w-7 text-[#B4FF00]" />
                  <div>
                    <p className="font-display text-lg font-bold text-white">
                      Ask your DripCheck Stylist
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Suggestions reference items you already own in your
                      Wardrobe whenever available.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {STARTER_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={sending}
                        onClick={() => handleSend(q)}
                        className="rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-[#B4FF00]/50 hover:text-[#B4FF00]"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeConv.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === "user"
                          ? "bg-[#B4FF00] text-black font-medium"
                          : "border border-white/10 bg-[#0A0A0D] text-zinc-100"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.content}</p>

                      {msg.referenced_items.length > 0 && (
                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 border-t border-white/10 pt-3">
                          {msg.referenced_items.map((item) => (
                            <div
                              key={item.id}
                              className="overflow-hidden rounded-xl border border-white/10 bg-[#141419]"
                            >
                              <img
                                src={resolveMediaUrl(item.image_url)}
                                alt={item.name}
                                className="aspect-square w-full object-cover"
                              />
                              <p className="truncate px-2 py-1 text-[10px] font-bold text-white">
                                {item.name}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="mt-4 flex gap-2 border-t border-white/10 pt-4"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask e.g. 'Which shoes work better for a date?'"
                className="flex-1 rounded-xl border border-white/10 bg-[#0A0A0D] px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-5 py-3 text-xs font-bold text-black hover:bg-[#c8ff3d] disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function StylistChatPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-zinc-400">
          Loading AI Stylist...
        </div>
      }
    >
      <StylistChatContent />
    </Suspense>
  );
}
