"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, KeyRound, Sparkles } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";

type AuthMode = "register" | "login" | "reset";

function AuthFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode =
    searchParams.get("mode") === "login"
      ? "login"
      : searchParams.get("mode") === "reset"
        ? "reset"
        : "register";

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [devResetToken, setDevResetToken] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setSubmitting(true);

    try {
      if (mode === "register") {
        const res = await api.register({
          email,
          username,
          display_name: displayName || undefined,
          password,
        });
        router.push(res.onboarding_completed ? "/drip-check" : "/onboarding");
      } else if (mode === "login") {
        const res = await api.login({ identifier, password });
        router.push(res.onboarding_completed ? "/" : "/onboarding");
      } else {
        if (!resetToken) {
          const res = await api.requestPasswordReset(resetEmail);
          setStatusMsg(res.message);
          if (res.dev_reset_token) {
            setDevResetToken(res.dev_reset_token);
            setResetToken(res.dev_reset_token);
          }
        } else {
          const res = await api.confirmPasswordReset(resetToken, newPassword);
          setStatusMsg(res.message);
          setDevResetToken(null);
          setResetToken("");
          setNewPassword("");
          setMode("login");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-4 sm:py-10">
      <div className="rounded-3xl border border-white/10 bg-[#121216] p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#B4FF00]">
          <Sparkles className="h-4 w-4" />
          DripCheck Account
        </div>

        <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
          {mode === "register"
            ? "Create your fit profile"
            : mode === "login"
              ? "Welcome back"
              : "Reset your password"}
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          {mode === "register"
            ? "Save Drip Checks, track your Drip Score, and dial in your aesthetics."
            : mode === "login"
              ? "Sign in with your email or username."
              : "Generate a single-use reset token and set a fresh password."}
        </p>

        {/* Mode Switcher */}
        <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-2xl bg-[#0A0A0D] p-1 border border-white/10">
          {(
            [
              ["register", "Sign Up"],
              ["login", "Log In"],
              ["reset", "Reset"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setMode(key);
                setError(null);
                setStatusMsg(null);
              }}
              className={`rounded-xl py-2 text-xs font-bold transition-colors ${
                mode === key
                  ? "bg-[#B4FF00] text-black"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        {statusMsg && (
          <div className="mt-4 rounded-xl border border-[#B4FF00]/30 bg-[#B4FF00]/10 px-3.5 py-2.5 text-xs text-[#E8FFAD]">
            {statusMsg}
            {devResetToken && (
              <p className="mt-1.5 break-all font-mono text-[11px] text-[#B4FF00]">
                Dev Reset Token: {devResetToken}
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "register" && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={30}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="fit_curator"
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Display Name (optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nikhil"
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                />
              </div>
            </>
          )}

          {mode === "login" && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Email or Username
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com or fit_curator"
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                />
              </div>
            </>
          )}

          {mode === "reset" && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Account Email
                </label>
                <input
                  type="email"
                  required={!resetToken}
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Reset Token (paste if you already have one)
                </label>
                <input
                  type="text"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Leave empty to request a reset token"
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                />
              </div>

              {resetToken && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    New Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-[#0A0A0D] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#B4FF00] focus:outline-none"
                  />
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#B4FF00] px-5 py-3.5 text-sm font-bold text-black hover:bg-[#c8ff3d] disabled:opacity-60 transition-colors"
          >
            {mode === "reset" ? (
              <KeyRound className="h-4 w-4" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            {submitting
              ? "Working..."
              : mode === "register"
                ? "Create Account"
                : mode === "login"
                  ? "Log In"
                  : resetToken
                    ? "Confirm New Password"
                    : "Request Reset Token"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="py-12 text-center text-sm text-zinc-400">Loading...</div>}>
        <AuthFormContent />
      </Suspense>
    </AppShell>
  );
}
