"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { DripScoreCard } from "@/components/DripScoreCard";
import { api, getStoredToken } from "@/lib/api";
import type { DripCheckDetail, UserMe } from "@/lib/types";

export default function DripCheckDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const [user, setUser] = useState<UserMe | null>(null);
  const [analysis, setAnalysis] = useState<DripCheckDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/auth?mode=login");
      return;
    }

    Promise.all([api.getMe(), api.getDripCheck(params.id)])
      .then(([me, detail]) => {
        setUser(me);
        setAnalysis(detail);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Could not load Drip Check.");
      })
      .finally(() => setLoading(false));
  }, [params.id, router]);

  async function handleToggleSave(nextSaved: boolean) {
    if (!analysis) return;
    setBusy(true);
    try {
      const updated = await api.toggleSaveDripCheck(analysis.id, nextSaved);
      setAnalysis(updated);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!analysis) return;
    setBusy(true);
    try {
      await api.deleteDripCheck(analysis.id);
      router.push("/drip-check");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <Link
          href="/drip-check"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Drip Check
        </Link>

        {loading && (
          <div className="py-12 text-center text-sm text-zinc-400">
            Loading Drip Check...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-200">
            {error}
          </div>
        )}

        {analysis && (
          <DripScoreCard
            analysis={analysis}
            onToggleSave={handleToggleSave}
            onDelete={handleDelete}
            busy={busy}
          />
        )}
      </div>
    </AppShell>
  );
}
