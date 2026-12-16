"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Clock, Layers } from "lucide-react";

interface PhasePreviewProps {
  phase: number;
  title: string;
  tagline: string;
  description: string;
  highlights: string[];
}

export function PhasePreviewPage({
  phase,
  title,
  tagline,
  description,
  highlights,
}: PhasePreviewProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-3xl border border-white/10 bg-[#121216] p-6 sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#B4FF00]/30 bg-[#B4FF00]/10 px-3 py-1 text-xs font-semibold text-[#B4FF00]">
          <Clock className="h-3.5 w-3.5" />
          Scheduled for Phase {phase}
        </div>

        <h1 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mt-1 text-sm font-medium text-[#B4FF00]">{tagline}</p>
        <p className="mt-4 text-sm leading-relaxed text-zinc-300 sm:text-base">
          {description}
        </p>

        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0A0A0D] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <Layers className="h-4 w-4 text-[#B4FF00]" />
            Planned Capabilities (Database Schema Ready)
          </div>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {highlights.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-xl bg-white/[0.03] px-3.5 py-2.5 text-sm text-zinc-200"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B4FF00]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/drip-check"
            className="inline-flex items-center gap-2 rounded-2xl bg-[#B4FF00] px-5 py-3 text-sm font-bold text-black hover:bg-[#c8ff3d] transition-colors"
          >
            Run Live Drip Check (Phase 1)
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white hover:bg-white/[0.08] transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
