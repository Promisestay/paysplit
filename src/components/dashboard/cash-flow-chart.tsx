"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Table, BarChart3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorState } from "@/components/ui/error-state";
import { normalizeError } from "@/lib/api/error-normalizer";
import { useDashboardCashFlow } from "@/lib/api/hooks";
import { useSalaryBaseline } from "@/lib/hooks/use-salary-baseline";
import { formatNgn } from "@/lib/money/kobo";
import {
  EMPTY_BASELINE_LABELS,
  computeSymmetricAxis,
  formatYAxisTick,
  getDateRangeParams,
  mapCashFlowBuckets,
} from "@/components/dashboard/cash-flow-helpers";
import { CashFlowTable } from "@/components/dashboard/cash-flow-table";

interface CustomTooltipPayload {
  payload?: {
    label: string;
    walletsKobo: number;
    beneficiariesKobo: number;
  };
}

function CashFlowTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayload[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-control border border-border bg-surface px-3.5 py-2.5 shadow-card">
      <p className="mb-1.5 text-caption font-medium text-text-secondary">{row.label}</p>
      <div className="space-y-1 text-caption">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-primary-text">
            <span className="h-2 w-2 rounded-full bg-primary-text" aria-hidden="true" />
            Wallets
          </span>
          <span className="font-semibold tabular-nums text-primary-text">
            {formatNgn(Math.abs(row.walletsKobo), { signed: row.walletsKobo > 0, forceDecimals: true })}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
            <span className="h-2 w-2 rounded-full bg-ink" aria-hidden="true" />
            Beneficiaries
          </span>
          <span className="font-semibold tabular-nums text-status-error">
            {row.beneficiariesKobo > 0
              ? `-${formatNgn(row.beneficiariesKobo, { forceDecimals: true })}`
              : formatNgn(0, { forceDecimals: true })}
          </span>
        </div>
      </div>
    </div>
  );
}

export function CashFlowChart() {
  const [range, setRange] = React.useState("9m");
  const [viewMode, setViewMode] = React.useState<"chart" | "table">("chart");
  const rangeDates = getDateRangeParams(range);
  const cashFlowQuery = useDashboardCashFlow(rangeDates.from, rangeDates.to);
  const baseline = useSalaryBaseline();

  const totalKobo = baseline.confirmedSalaryKobo ?? baseline.salaryBalanceKobo;
  const buckets = React.useMemo(
    () => mapCashFlowBuckets(cashFlowQuery.data),
    [cashFlowQuery.data],
  );

  const tableData = buckets.map((b) => ({
    label: b.label,
    walletsKobo: b.walletsKobo,
    beneficiariesKobo: b.beneficiariesKobo,
  }));

  const hasNonZeroValues = buckets.some((b) => b.walletsKobo !== 0 || b.beneficiariesKobo !== 0);
  const chartData =
    buckets.length > 0
      ? buckets.map((b) => ({
          label: b.label,
          wallets: Math.round(b.walletsKobo / 100),
          beneficiaries: -Math.abs(Math.round(b.beneficiariesKobo / 100)),
          walletsKobo: b.walletsKobo,
          beneficiariesKobo: b.beneficiariesKobo,
        }))
      : EMPTY_BASELINE_LABELS.map((label) => ({
          label,
          wallets: 0,
          beneficiaries: 0,
          walletsKobo: 0,
          beneficiariesKobo: 0,
        }));

  const maxAbsNaira = hasNonZeroValues
    ? chartData.reduce(
        (max, d) => Math.max(max, Math.abs(d.wallets), Math.abs(d.beneficiaries)),
        0,
      )
    : 0;
  const { domain, ticks } = computeSymmetricAxis(maxAbsNaira);

  return (
    <Card className="h-full min-w-0 border-border/90 shadow-none">
      <CardHeader className="flex-col items-start gap-2.5 p-4 pb-2 sm:flex-row sm:items-start sm:justify-between sm:p-5 sm:pb-2">
        <div>
          <CardTitle className="text-body font-medium text-text-primary">
            Salary Allocation &amp; Split Cash Flow
          </CardTitle>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
            <p className="text-page-title font-semibold tabular-nums text-text-primary">
              {formatNgn(totalKobo, { forceDecimals: true })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-3 text-caption text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
              Wallets
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-ink" aria-hidden="true" />
              Beneficiaries
            </span>
          </div>

          <Select value={range} onValueChange={setRange}>
            <SelectTrigger aria-label="Select cash flow date range" className="h-8 w-36 text-button-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="9m">Last 9 months</SelectItem>
              <SelectItem value="30d">Last 30 days</SelectItem>
              <SelectItem value="60d">Last 60 days</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={viewMode === "chart" ? "Switch cash flow view to accessible data table" : "Switch cash flow view to chart"}
            onClick={() => setViewMode((m) => (m === "chart" ? "table" : "chart"))}
          >
            {viewMode === "chart" ? (
              <>
                <Table className="h-3.5 w-3.5" aria-hidden="true" />
                Table
              </>
            ) : (
              <>
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                Chart
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-4 pt-2 sm:p-5 sm:pt-2">
        {cashFlowQuery.isError ? (
          <ErrorState
            error={normalizeError(cashFlowQuery.error)}
            onRetry={() => void cashFlowQuery.refetch()}
          />
        ) : viewMode === "table" ? (
          <CashFlowTable rows={tableData} />
        ) : (
          <div
            role="region"
            aria-label="Salary allocation and split cash flow bar chart"
            className="h-[308px] w-full"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                stackOffset="sign"
                margin={{ top: 10, right: 12, left: -8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="walletsFadeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#33A7F5" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#EAF4FF" stopOpacity={0.25} />
                  </linearGradient>
                  <linearGradient id="beneficiariesFadeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0F0F10" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#0F0F10" stopOpacity={0.75} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" />
                <ReferenceLine y={0} stroke="#4B5563" strokeDasharray="4 4" strokeWidth={1.25} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: "#4B5563", fontFamily: "var(--font-inter), sans-serif" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  width={68}
                  domain={domain}
                  ticks={ticks}
                  tick={{ fontSize: 12, fill: "#4B5563", fontFamily: "var(--font-inter), sans-serif" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatYAxisTick}
                />
                <Tooltip
                  cursor={{
                    stroke: "#111111",
                    strokeWidth: 1,
                    strokeDasharray: "4 4",
                    fill: "rgba(234, 244, 255, 0.25)",
                  }}
                  content={<CashFlowTooltip />}
                />
                <Bar
                  dataKey="wallets"
                  stackId="cashflow"
                  fill="url(#walletsFadeGradient)"
                  stroke="#33A7F5"
                  strokeWidth={1}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                />
                <Bar
                  dataKey="beneficiaries"
                  stackId="cashflow"
                  fill="url(#beneficiariesFadeGradient)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
