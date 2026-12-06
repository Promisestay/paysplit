"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pause, Pencil, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { AlertBanner } from "@/components/ui/alert-banner";
import { SplitRuleModal } from "@/components/split-rules/split-rule-modal";
import { useSession } from "@/context/session-context";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import { queryKeys, useSplitRuleDetail, useSplitRuns } from "@/lib/api/hooks";
import { formatSplitRunTrigger } from "@/lib/api/formatters";
import { findSplitRuleForDestination, mapSplitRunStatus } from "@/lib/api/split-run-helpers";
import { formatLocalDateTimeLabel } from "@/lib/money/dates";
import { formatNgn } from "@/lib/money/kobo";
import { isKycApproved } from "@/lib/utils/mask";

export default function SplitRuleDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, onboarding } = useSession();

  const ruleId = params.id;
  const ruleQuery = useSplitRuleDetail(ruleId);
  const runsQuery = useSplitRuns({ page: 1, limit: 25 });
  const [editOpen, setEditOpen] = React.useState(false);

  const kycOk = isKycApproved(String(user?.kycStatus ?? onboarding?.kycStatus ?? "not_started"));

  const toggleMutation = useMutation({
    mutationFn: (nextStatus: "active" | "paused") =>
      apiRequest(`/split-rules/${ruleId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.splitRuleDetail(ruleId) });
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest(`/split-rules/${ruleId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
      router.replace("/split-rules");
    },
  });

  if (ruleQuery.isPending) {
    return <CardSkeleton rows={4} />;
  }

  if (ruleQuery.isError) {
    return <ErrorState error={normalizeError(ruleQuery.error)} onRetry={() => void ruleQuery.refetch()} />;
  }

  const rule = ruleQuery.data;
  if (!rule) {
    return (
      <EmptyState
        title="Split rule not found"
        description="This split rule could not be located."
        action={
          <Button asChild>
            <Link href="/split-rules">Back to Split Rules</Link>
          </Button>
        }
      />
    );
  }

  const relatedRuns = (runsQuery.data?.items ?? []).filter((run) => {
    const matchedTx = (run.transactions ?? []).some(
      (tx) => findSplitRuleForDestination(tx.destination, [rule]) !== null,
    );
    const matchedSkipped = (run.skipped ?? []).some(
      (item) => item.ruleId === rule.id || item.splitRuleId === rule.id,
    );
    return matchedTx || matchedSkipped;
  });

  const isActive = rule.status === "active";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-page-title text-text-primary">{rule.name}</h1>
            <StatusBadge status={rule.status} />
          </div>
          <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
            <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
              Dashboard
            </Link>{" "}
            /{" "}
            <Link href="/split-rules" className="text-primary-text underline underline-offset-2">
              Split Rules
            </Link>{" "}
            / <span>{rule.name}</span>
          </nav>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!isActive && !kycOk}
            title={!isActive && !kycOk ? "Complete KYC verification to activate rules" : undefined}
            loading={toggleMutation.isPending}
            loadingText={isActive ? "Pausing…" : "Activating…"}
            onClick={() => toggleMutation.mutate(isActive ? "paused" : "active")}
          >
            {isActive ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
            {isActive ? "Pause Rule" : "Activate Rule"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            loading={deleteMutation.isPending}
            loadingText="Deleting…"
            onClick={() => deleteMutation.mutate()}
          >
            <Trash2 className="h-3.5 w-3.5 text-status-error" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      {!kycOk ? (
        <AlertBanner
          tone="warning"
          title="KYC approval required for execution"
          description="This rule instruction is saved, but cannot execute until your KYC verification is approved."
        />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Rule Configuration (Instruction)</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-caption sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-text-secondary">Destination</dt>
              <dd className="mt-1 text-card-title font-semibold text-text-primary">
                {rule.destinationName ?? rule.destinationType} ({rule.destinationType})
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">Allocation Method &amp; Value</dt>
              <dd className="mt-1 text-card-title font-semibold text-primary-text">
                {rule.method === "fixed"
                  ? formatNgn(rule.value)
                  : `${rule.value}% of original salary`}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">Priority</dt>
              <dd className="mt-1 text-card-title font-semibold text-text-primary">Priority {rule.priority}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Created</dt>
              <dd className="mt-1 text-card-title font-semibold text-text-primary">
                {rule.createdAt ? new Date(rule.createdAt).toLocaleDateString("en-NG") : "—"}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Execution History (Processed Runs)</CardTitle>
        </CardHeader>
        <CardContent>
          {runsQuery.isPending ? (
            <CardSkeleton rows={3} />
          ) : relatedRuns.length === 0 ? (
            <EmptyState
              title="No executions recorded for this rule yet"
              description="A rule is your instruction; each time a split runs against confirmed salary, the processing record appears here."
            />
          ) : (
            <div className="divide-y divide-border text-table-cell">
              {relatedRuns.map((run) => {
                const mappedStatus = mapSplitRunStatus(run.status);
                return (
                  <Link
                    key={run.id}
                    href={`/split-runs/${run.id}`}
                    className="flex items-center justify-between py-3 hover:bg-background/80"
                  >
                    <div>
                      <p className="font-semibold text-text-primary">
                        {formatSplitRunTrigger(run.trigger)}
                      </p>
                      <p className="text-text-secondary">
                        {formatLocalDateTimeLabel(run.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={mappedStatus.status} labelOverride={mappedStatus.label} />
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <SplitRuleModal
        open={editOpen}
        onOpenChange={setEditOpen}
        rule={rule}
        kycApproved={kycOk}
      />
    </div>
  );
}
