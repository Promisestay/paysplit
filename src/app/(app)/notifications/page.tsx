"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import { useNotifications } from "@/lib/api/hooks";
import { formatNotificationText } from "@/lib/api/formatters";
import { cn } from "@/lib/utils/cn";

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [page, setPage] = React.useState(1);

  const notifQuery = useNotifications({ page, limit: 15, unreadOnly });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiRequest("/notifications/read-all", { method: "POST" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const items = notifQuery.data?.items ?? [];
  const meta = notifQuery.data?.meta ?? { page: 1, totalPages: 1 };
  const unreadCount = notifQuery.data?.unreadCount ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-page-title text-text-primary">
            Notifications
          </h1>
          <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
            <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
              Dashboard
            </Link>{" "}
            / <span>Notifications</span>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-control border border-border bg-surface p-0.5 text-button-sm">
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(false);
                setPage(1);
              }}
              className={cn(
                "rounded-control px-3 py-1.5 font-medium",
                !unreadOnly ? "bg-ink text-white" : "text-text-secondary",
              )}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(true);
                setPage(1);
              }}
              className={cn(
                "rounded-control px-3 py-1.5 font-medium",
                unreadOnly ? "bg-ink text-white" : "text-text-secondary",
              )}
            >
              Unread ({unreadCount})
            </button>
          </div>
          {unreadCount > 0 ? (
            <Button
              variant="outline"
              size="sm"
              loading={markAllMutation.isPending}
              loadingText="Updating…"
              onClick={() => markAllMutation.mutate()}
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark all read
            </Button>
          ) : null}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity &amp; Security Alerts</CardTitle>
        </CardHeader>
        <CardContent>
          {notifQuery.isPending ? (
            <CardSkeleton rows={4} />
          ) : notifQuery.isError ? (
            <ErrorState
              error={normalizeError(notifQuery.error)}
              onRetry={() => void notifQuery.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title={unreadOnly ? "No unread notifications" : "No notifications yet"}
              description="Verification updates, salary arrivals, split outcomes, and failed transfer alerts appear here."
              icon={<Bell className="h-5 w-5" aria-hidden="true" />}
            />
          ) : (
            <div className="space-y-4">
              <div className="divide-y divide-border">
                {items.map((n) => {
                  const isRead = Boolean(n.read ?? n.isRead);
                  const txId = n.data?.transactionId;
                  const needsManualRun =
                    (n.type ?? "").toLowerCase() === "salary_received" &&
                    n.data?.autoSplit === false;
                  return (
                    <div
                      key={n.id}
                      className={cn(
                        "flex items-start justify-between gap-4 py-3.5 text-caption",
                        !isRead && "rounded-control bg-primary-tint/30 px-3",
                      )}
                    >
                      <div className="space-y-1.5">
                        <p className="text-card-title font-semibold text-text-primary">
                          {n.title ?? "PaySplit Alert"}
                        </p>
                        <p className="text-text-secondary">
                          {formatNotificationText(n.body, n.message, n.title)}
                        </p>
                        {(txId || needsManualRun) ? (
                          <div className="flex flex-wrap items-center gap-3 pt-0.5">
                            {txId ? (
                              <Link
                                href={`/transactions?transactionId=${encodeURIComponent(txId)}`}
                                className="text-button-sm font-medium text-primary-text hover:underline"
                              >
                                View transaction
                              </Link>
                            ) : null}
                            {needsManualRun ? (
                              <Button asChild size="sm" variant="secondary">
                                <Link href="/split-rules?action=run-now">Run Now</Link>
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                        <p className="text-caption text-text-secondary">
                          {n.createdAt ? new Date(n.createdAt).toLocaleString("en-NG") : "—"}
                        </p>
                      </div>
                      {!isRead ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => markReadMutation.mutate(n.id)}
                        >
                          Mark read
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-caption text-text-secondary">
                <span>
                  Page {meta.page} of {meta.totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
