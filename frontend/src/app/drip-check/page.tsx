"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ImagePlus,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { DripScoreCard } from "@/components/DripScoreCard";
import { api, getStoredToken, resolveMediaUrl } from "@/lib/api";
import { AESTHETICS, OCCASIONS } from "@/lib/constants";
import type { DripCheckDetail, DripCheckSummary, UserMe } from "@/lib/types";

export default function DripCheckPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [user, setUser] = useState<UserMe | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [occasion, setOccasion] = useState<string>(OCCASIONS[0]);
  const [aesthetic, setAesthetic] = useState<string>(AESTHETICS[0]);

  const [analyzing, setAnalyzing] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DripCheckDetail | null>(null);
  const [history, setHistory] = useState<DripCheckSummary[]>([]);
  const [loadingPage, setLoadingPage] = useState(true);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/auth?mode=login");
      return;
    }

    Promise.all([api.getMe(), api.listDripChecks({ limit: 20 })])
      .then(([me, list]) => {
        setUser(me);
        if (me.profile.preferred_aesthetics?.length > 0) {
          const firstPref = me.profile.preferred_aesthetics[0];
          if ((AESTHETICS as readonly string[]).includes(firstPref)) {
            setAesthetic(firstPref);
          }
        }
        setHistory(list.items);
      })
      .catch(() => router.replace("/auth?mode=login"))
      .finally(() => setLoadingPage(false));
  }, [router]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleFileSelected(file: File | undefined) {
    if (!file) return;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setError(null);
  }

  function handleRemoveFile() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError("Upload a full-body outfit photo first.");
      return;
    }

    setAnalyzing(true);
    setError(null);
    try {
      const analysis = await api.createDripCheck({
        file: selectedFile,
        occasion,
        aesthetic,
        save_result: true,
      });
      setResult(analysis);
      const list = await api.listDripChecks({ limit: 20 });
      setHistory(list.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze outfit.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleToggleSave(nextSaved: boolean) {
    if (!result) return;
    setBusyAction(true);
    try {
      const updated = await api.toggleSaveDripCheck(result.id, nextSaved);
      setResult(updated);
      const list = await api.listDripChecks({ limit: 20 });
      setHistory(list.items);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteCurrent() {
    if (!result) return;
    setBusyAction(true);
    try {
      await api.deleteDripCheck(result.id);
      setResult(null);
      const list = await api.listDripChecks({ limit: 20 });
      setHistory(list.items);
    } finally {
      setBusyAction(false);
    }
  }

  if (loadingPage) {
    return (
      <AppShell>
        <div className="py-16 text-center text-sm text-zinc-400">
          Loading Drip Check...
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
              <Sparkles className="h-3.5 w-3.5" />
              AI Outfit Evaluation
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Drip Check
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Drop a full-body photo, pick your occasion & target vibe, and see
              if the fit goes hard.
            </p>
          </div>
          {result && (
            <button
              type="button"
              onClick={() => {
                setResult(null);
                handleRemoveFile();
              }}
              className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/[0.1]"
            >
              Check Another Fit
            </button>
          )}
        </div>

        {/* Upload & Analysis Form */}
        {!result ? (
          <form
            onSubmit={handleSubmit}
            className="grid gap-6 lg:grid-cols-12"
          >
            {/* Left: Image Upload + Preview / Replace / Remove */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-white/10 bg-[#121216] p-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                />

                {!previewUrl ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-white/15 bg-[#0A0A0D] px-6 text-center transition-colors hover:border-[#B4FF00]/60"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#B4FF00]/15 text-[#B4FF00]">
                      <UploadCloud className="h-7 w-7" />
                    </div>
                    <div>
                      <p className="font-display text-base font-bold text-white">
                        Upload Full-Body Fit
                      </p>
                      <p className="mt-1 text-xs text-zinc-400">
                        JPEG, PNG, or WebP up to 10 MB. Clear lighting & visible
                        footwear give the sharpest score.
                      </p>
                    </div>
                    <span className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#B4FF00] px-4 py-2 text-xs font-bold text-black">
                      <ImagePlus className="h-3.5 w-3.5" />
                      Choose Photo
                    </span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black">
                      <img
                        src={previewUrl}
                        alt="Outfit preview"
                        className="aspect-[3/4] w-full object-cover"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/[0.1]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveFile}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Occasion & Aesthetic Selection */}
            <div className="flex flex-col justify-between gap-6 rounded-3xl border border-white/10 bg-[#121216] p-6 lg:col-span-7">
              <div className="space-y-6">
                {error && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                    {error}
                  </div>
                )}

                <div>
                  <label className="mb-2.5 block text-xs font-bold uppercase tracking-wider text-zinc-400">
                    1. Select Occasion
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {OCCASIONS.map((item) => {
                      const active = occasion === item;
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setOccasion(item)}
                          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                            active
                              ? "bg-[#B4FF00] text-black shadow-[0_0_15px_rgba(180,255,0,0.2)]"
                              : "border border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25"
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-2.5 block text-xs font-bold uppercase tracking-wider text-zinc-400">
                    2. Select Target Aesthetic
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AESTHETICS.map((item) => {
                      const active = aesthetic === item;
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setAesthetic(item)}
                          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                            active
                              ? "bg-white text-black"
                              : "border border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25"
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-white/10 pt-5">
                <button
                  type="submit"
                  disabled={analyzing || !selectedFile}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#B4FF00] px-6 py-4 text-sm font-bold text-black shadow-[0_0_25px_rgba(180,255,0,0.25)] hover:bg-[#c8ff3d] disabled:cursor-not-allowed disabled:opacity-50 transition-all"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing fit & calculating Drip Score...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Analyze Outfit & Get Drip Score
                    </>
                  )}
                </button>
                <p className="text-center text-[11px] text-zinc-500">
                  Feedback evaluates your outfit styling only—never personal
                  appearance.
                </p>
              </div>
            </div>
          </form>
        ) : (
          <DripScoreCard
            analysis={result}
            onToggleSave={handleToggleSave}
            onDelete={handleDeleteCurrent}
            busy={busyAction}
          />
        )}

        {/* Previous Drip Checks History */}
        <section className="space-y-4 border-t border-white/10 pt-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">
              Previous Drip Checks ({history.length})
            </h2>
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-zinc-400">
              Your analyzed fits will appear here so you can compare progress
              over time.
            </p>
          ) : (
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
              {history.map((item) => (
                <Link
                  key={item.id}
                  href={`/drip-check/${item.id}`}
                  className="group overflow-hidden rounded-2xl border border-white/10 bg-[#121216] hover:border-[#B4FF00]/50 transition-colors"
                >
                  <div className="relative aspect-[3/4] bg-black">
                    <img
                      src={resolveMediaUrl(item.image_url)}
                      alt={`${item.occasion} - ${item.aesthetic}`}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute right-2.5 top-2.5 rounded-full bg-black/80 px-2.5 py-1 font-display text-xs font-bold text-[#B4FF00] border border-[#B4FF00]/30">
                      {item.overall_score.toFixed(1)}
                    </span>
                  </div>
                  <div className="p-3">
                    <p className="truncate text-xs font-bold text-white">
                      {item.occasion}
                    </p>
                    <p className="truncate text-[11px] text-zinc-400">
                      {item.aesthetic} ·{" "}
                      {new Date(item.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
