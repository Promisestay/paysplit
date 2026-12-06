"use client";

import Link from "next/link";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { normalizeError } from "@/lib/api/error-normalizer";
import { useSalaryBaseline } from "@/lib/hooks/use-salary-baseline";
import { formatNgn } from "@/lib/money/kobo";

export function SalaryPartitionDonut() {
  const baseline = useSalaryBaseline();
  const { summaryQuery, confirmedSalaryKobo, salaryBalanceKobo, confirmedAllocatedThisCycleKobo } =
    baseline;

  if (summaryQuery.isError) {
    return (
      <Card className="h-full min-w-0 border-border/90 p-5 shadow-none">
        <ErrorState
          error={normalizeError(summaryQuery.error)}
          onRetry={() => void summaryQuery.refetch()}
        />
      </Card>
    );
  }

  const summary = summaryQuery.data;
  const partitionObj = summary?.partition;
  const walletsKobo =
    Number(partitionObj?.toWallets ?? partitionObj?.wallets ?? confirmedAllocatedThisCycleKobo) || 0;
  const beneficiariesKobo =
    Number(partitionObj?.toBeneficiaries ?? partitionObj?.beneficiaries ?? 0) || 0;
  const hasConfirmedPartitionFunds =
    confirmedSalaryKobo !== null ||
    salaryBalanceKobo > 0 ||
    walletsKobo > 0 ||
    beneficiariesKobo > 0;
  const remainingKobo = hasConfirmedPartitionFunds
    ? Number(partitionObj?.remaining ?? summary?.salaryRemaining ?? salaryBalanceKobo) || 0
    : 0;

  const total = Math.max(0, remainingKobo + walletsKobo + beneficiariesKobo);
  const remainingPct = total > 0 ? Math.round((remainingKobo / total) * 100) : 0;

  const data =
    total > 0
      ? [
          { name: "Beneficiaries", value: beneficiariesKobo, color: "#0F0F10" },
          { name: "Remaining", value: remainingKobo, color: "#E5E7EB" },
          { name: "Wallets", value: walletsKobo, color: "#33A7F5" },
        ].filter((d) => d.value > 0)
      : [{ name: "Remaining", value: 1, color: "#E5E7EB" }];

  return (
    <Card className="h-full min-w-0 border-border/90 shadow-none">
      <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-2">
        <CardTitle className="text-body font-medium text-text-primary">Salary Partition</CardTitle>
        <Link
          href="/split-rules"
          className="inline-flex items-center gap-0.5 text-button-sm text-primary-text hover:underline"
        >
          See rules
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </CardHeader>
      <CardContent className="p-4 pt-1 sm:p-5 sm:pt-1">
        <div className="flex h-full flex-col justify-between rounded-card border border-border/80 bg-surface p-4">
          <div className="relative mx-auto my-auto h-[252px] w-full max-w-[230px]">
            <div aria-hidden="true" className="h-full w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="value"
                    nameKey="name"
                    startAngle={90}
                    endAngle={-270}
                    innerRadius={64}
                    outerRadius={76}
                    paddingAngle={total > 0 ? 2 : 0}
                    cornerRadius={6}
                    strokeWidth={0}
                    rootTabIndex={-1}
                  >
                    {data.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  {total > 0 ? (
                    <Tooltip formatter={(val: number) => formatNgn(val, { forceDecimals: true })} />
                  ) : null}
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 h-[116px] w-[116px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-border"
            />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
              <span className="text-caption text-text-secondary">Salary Remaining</span>
              <span className="mt-0.5 max-w-[106px] truncate text-body-lg font-semibold tabular-nums text-text-primary">
                {formatNgn(remainingKobo, { forceDecimals: true })}
              </span>
              <span className="mt-0.5 text-label text-status-success">
                {total > 0 ? `${remainingPct}% Left` : "-% Left"}
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-border sm:border-t-0 sm:pt-2">
            <Link
              href="/destinations?tab=wallets"
              className="group flex items-center justify-between gap-2 rounded-control sm:pr-3 transition-colors hover:bg-background"
            >
              <div className="flex items-stretch gap-2.5">
                <span className="w-1 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <div>
                  <p className="text-caption text-text-secondary">To Wallets</p>
                  <p className="mt-0.5 text-body-lg font-semibold tabular-nums text-text-primary">
                    {formatNgn(walletsKobo, { forceDecimals: true })}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-text-secondary group-hover:text-text-primary" aria-hidden="true" />
            </Link>
            <Link
              href="/destinations?tab=beneficiaries"
              className="group flex items-center justify-between gap-2 rounded-control sm:pl-3 transition-colors hover:bg-background"
            >
              <div className="flex items-stretch gap-2.5">
                <span className="w-1 shrink-0 rounded-full bg-ink" aria-hidden="true" />
                <div>
                  <p className="text-caption text-text-secondary">To Beneficiaries</p>
                  <p className="mt-0.5 text-body-lg font-semibold tabular-nums text-text-primary">
                    {formatNgn(beneficiariesKobo, { forceDecimals: true })}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-text-secondary group-hover:text-text-primary" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
