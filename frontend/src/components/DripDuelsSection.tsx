"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  ImagePlus,
  Loader2,
  Plus,
  Swords,
  Trash2,
  X,
} from "lucide-react";

import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import { AESTHETICS, OCCASIONS } from "@/lib/constants";
import type { DripDuel } from "@/lib/types";

interface DripDuelsSectionProps {
  currentUserId?: string | null;
}

export function DripDuelsSection({ currentUserId }: DripDuelsSectionProps) {
  const router = useRouter();
  const fitARef = useRef<HTMLInputElement | null>(null);
  const fitBRef = useRef<HTMLInputElement | null>(null);

  const [duels, setDuels] = useState<DripDuel[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create Duel Modal
  const [openCreate, setOpenCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [occasion, setOccasion] = useState<string>(OCCASIONS[0]);
  const [aesthetic, setAesthetic] = useState<string>(AESTHETICS[0]);
  const [durationHours, setDurationHours] = useState<string>("24");
  const [fitAFile, setFitAFile] = useState<File | null>(null);
  const [fitBFile, setFitBFile] = useState<File | null>(null);
  const [previewA, setPreviewA] = useState<string | null>(null);
  const [previewB, setPreviewB] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function loadDuels(nextStatus: string = statusFilter) {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listDuels({
        status: nextStatus || undefined,
      });
      setDuels(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Drip Duels.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDuels("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateDuel(e: React.FormEvent) {
    e.preventDefault();
    if (!fitAFile || !fitBFile) {
      setError("Upload both Fit A and Fit B photos to start a Drip Duel.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const created = await api.createDuel({
        title,
        occasion,
        aesthetic,
        duration_hours: durationHours ? Number(durationHours) : null,
        fit_a: fitAFile,
        fit_b: fitBFile,
      });
      setDuels((prev) => [created, ...prev]);
      setOpenCreate(false);
      setTitle("");
      setFitAFile(null);
      setFitBFile(null);
      setPreviewA(null);
      setPreviewB(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create Drip Duel.");
    } finally {
      setCreating(false);
    }
  }

  async function handleVote(duel: DripDuel, choice: "A" | "B") {
    if (!getStoredToken()) {
      router.push("/auth?mode=login");
      return;
    }
    setBusyId(duel.id);
    setError(null);
    try {
      const updated = await api.voteDuel(duel.id, choice);
      setDuels((prev) => prev.map((d) => (d.id === duel.id ? updated : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit duel vote.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCloseDuel(duelId: string) {
    setBusyId(duelId);
    try {
      const updated = await api.closeDuel(duelId);
      setDuels((prev) => prev.map((d) => (d.id === duelId ? updated : d)));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteDuel(duelId: string) {
    setBusyId(duelId);
    try {
      await api.deleteDuel(duelId);
      setDuels((prev) => prev.filter((d) => d.id !== duelId));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#121216] p-4">
        <div className="flex items-center gap-2">
          {(
            [
              ["", "All Duels"],
              ["active", "Active"],
              ["closed", "Closed"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setStatusFilter(val);
                loadDuels(val);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                statusFilter === val
                  ? "bg-[#B4FF00] text-black"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (!getStoredToken()) {
              router.push("/auth?mode=login");
              return;
            }
            setOpenCreate(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-4 py-2.5 text-xs font-bold text-black hover:bg-[#c8ff3d]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Create Drip Duel
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-zinc-400">
          Loading Drip Duels...
        </div>
      ) : duels.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/15 bg-[#101014] p-10 text-center space-y-3">
          <Swords className="mx-auto h-7 w-7 text-[#B4FF00]" />
          <p className="font-display text-lg font-bold text-white">
            No Drip Duels yet
          </p>
          <p className="text-xs text-zinc-400">
            Put two outfit options head-to-head and let the community decide
            which fit wins.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {duels.map((duel) => {
            const isOwner = Boolean(currentUserId && currentUserId === duel.creator.id);
            const canVote = duel.status === "active" && duel.viewer_choice === null;
            const isBusy = busyId === duel.id;

            return (
              <div
                key={duel.id}
                className="rounded-3xl border border-white/10 bg-[#121216] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          duel.status === "active"
                            ? "bg-[#B4FF00]/15 text-[#B4FF00]"
                            : "bg-white/10 text-zinc-300"
                        }`}
                      >
                        {duel.status}
                      </span>
                      <span className="text-xs font-semibold text-zinc-400">
                        {duel.occasion} · {duel.aesthetic}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold text-white">
                      {duel.title}
                    </h3>
                    <Link
                      href={`/users/${duel.creator.username}`}
                      className="text-xs text-zinc-400 hover:text-[#B4FF00]"
                    >
                      by @{duel.creator.username}
                    </Link>
                  </div>

                  {isOwner && (
                    <div className="flex items-center gap-1.5">
                      {duel.status === "active" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCloseDuel(duel.id)}
                          className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/[0.08]"
                        >
                          Close
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteDuel(duel.id)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Fit A vs Fit B Side-by-Side */}
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      ["A", duel.fit_a_image_url, duel.votes_a, duel.pct_a],
                      ["B", duel.fit_b_image_url, duel.votes_b, duel.pct_b],
                    ] as const
                  ).map(([side, imgUrl, votes, pct]) => {
                    const picked = duel.viewer_choice === side;
                    return (
                      <div
                        key={side}
                        className={`overflow-hidden rounded-2xl border transition-all ${
                          picked
                            ? "border-[#B4FF00] ring-2 ring-[#B4FF00]/30"
                            : "border-white/10"
                        } bg-[#0A0A0D]`}
                      >
                        <div className="relative aspect-[3/4] bg-black">
                          <img
                            src={resolveMediaUrl(imgUrl)}
                            alt={`Fit ${side}`}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute left-2 top-2 rounded-full bg-black/80 px-2.5 py-0.5 font-display text-xs font-bold text-white">
                            Fit {side}
                          </span>
                          {picked && (
                            <span className="absolute right-2 top-2 rounded-full bg-[#B4FF00] p-1 text-black">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>

                        <div className="p-2.5 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#B4FF00]">
                              {pct}%
                            </span>
                            <span className="text-zinc-400">
                              {votes} {votes === 1 ? "vote" : "votes"}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={!canVote || isBusy}
                            onClick={() => handleVote(duel, side)}
                            className={`w-full rounded-xl py-2 text-xs font-bold transition-colors ${
                              picked
                                ? "bg-[#B4FF00] text-black"
                                : canVote
                                  ? "border border-white/15 bg-white/[0.06] text-white hover:bg-[#B4FF00] hover:text-black"
                                  : "bg-white/[0.03] text-zinc-500 cursor-not-allowed"
                            }`}
                          >
                            {picked
                              ? `Voted Fit ${side}`
                              : duel.viewer_choice
                                ? "Vote Locked"
                                : duel.status === "closed"
                                  ? "Closed"
                                  : `Vote Fit ${side}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Split Result Bar & Footer */}
                <div className="space-y-2">
                  <div className="flex h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="bg-[#B4FF00] transition-all duration-300"
                      style={{ width: `${duel.pct_a}%` }}
                    />
                    <div
                      className="bg-zinc-500 transition-all duration-300"
                      style={{ width: `${duel.pct_b}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>{duel.total_votes} total votes</span>
                    {duel.closes_at && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {duel.status === "closed" ? "Closed" : "Closes"}{" "}
                        {new Date(duel.closes_at).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Duel Modal */}
      {openCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto">
          <form
            onSubmit={handleCreateDuel}
            className="w-full max-w-xl rounded-3xl border border-white/15 bg-[#121216] p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">
                Launch a Drip Duel
              </h2>
              <button
                type="button"
                onClick={() => setOpenCreate(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                Duel Question / Title
              </label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Which outfit wins for a college fest?"
                className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <input
                  ref={fitARef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setFitAFile(f);
                      setPreviewA(URL.createObjectURL(f));
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => fitARef.current?.click()}
                  className="flex aspect-[3/4] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-white/15 bg-[#0A0A0D]"
                >
                  {previewA ? (
                    <img
                      src={previewA}
                      alt="Fit A"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-xs text-zinc-400">
                      <ImagePlus className="h-5 w-5 text-[#B4FF00]" />
                      Upload Fit A
                    </div>
                  )}
                </button>
              </div>

              <div>
                <input
                  ref={fitBRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setFitBFile(f);
                      setPreviewB(URL.createObjectURL(f));
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => fitBRef.current?.click()}
                  className="flex aspect-[3/4] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-white/15 bg-[#0A0A0D]"
                >
                  {previewB ? (
                    <img
                      src={previewB}
                      alt="Fit B"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-xs text-zinc-400">
                      <ImagePlus className="h-5 w-5 text-[#B4FF00]" />
                      Upload Fit B
                    </div>
                  )}
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Occasion
                </label>
                <select
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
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
                  value={aesthetic}
                  onChange={(e) => setAesthetic(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
                >
                  {AESTHETICS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Closing Time
                </label>
                <select
                  value={durationHours}
                  onChange={(e) => setDurationHours(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
                >
                  <option value="12">12 hours</option>
                  <option value="24">24 hours</option>
                  <option value="72">3 days</option>
                  <option value="">No deadline</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOpenCreate(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B4FF00] px-5 py-2 text-xs font-bold text-black"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Start Duel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
