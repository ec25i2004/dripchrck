"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { CommunityPostCard } from "@/components/CommunityPostCard";
import { api, getStoredToken } from "@/lib/api";
import type { CommunityPost, UserMe } from "@/lib/types";

export default function CommunityPostDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const [user, setUser] = useState<UserMe | null>(null);
  const [post, setPost] = useState<CommunityPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (getStoredToken()) {
      api
        .getMe()
        .then((me) => setUser(me))
        .catch(() => setUser(null));
    }
    api
      .getCommunityPost(params.id)
      .then((res) => setPost(res))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Post not found.")
      )
      .finally(() => setLoading(false));
  }, [params.id]);

  return (
    <AppShell user={user}>
      <div className="mx-auto max-w-2xl space-y-6">
        <Link
          href="/community"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Community Feed
        </Link>

        {loading && (
          <div className="py-12 text-center text-sm text-zinc-400">
            Loading post...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-200">
            {error}
          </div>
        )}

        {post && (
          <CommunityPostCard
            post={post}
            currentUserId={user?.id}
            detailed
            onUpdated={(updated) => setPost(updated)}
            onDeleted={() => router.push("/community")}
            onBlockedUser={() => router.push("/community")}
          />
        )}
      </div>
    </AppShell>
  );
}
