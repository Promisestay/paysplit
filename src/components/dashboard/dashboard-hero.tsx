"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, ChevronRight, Download, Lock, Play, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/lib/api/hooks";
import { formatNotificationText } from "@/lib/api/formatters";
import { downloadCsvStatement } from "@/lib/export/statements";
import { cn } from "@/lib/utils/cn";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

export function DashboardHero({
  firstName,
  kycOk,
  canRunNow,
  runNowDisabledReason,
  onOpenWalletModal,
  onOpenRunNow,
}: {
  firstName: string;
  kycOk: boolean;
  canRunNow: boolean;
  runNowDisabledReason?: string;
  onOpenWalletModal: () => void;
  onOpenRunNow: () => void;
}) {
  const [activeNoticeIdx, setActiveNoticeIdx] = React.useState(0);
  const [exporting, setExporting] = React.useState(false);

  const notificationsQuery = useNotifications({ page: 1, limit: 4 });
  const notices = notificationsQuery.data?.items ?? [];
  const safeNoticeIdx = activeNoticeIdx < notices.length ? activeNoticeIdx : 0;
  const activeNotice = notices[safeNoticeIdx];

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadCsvStatement({});
    } finally {
      setExporting(false);
    }
  };

  const noticeTxId = activeNotice?.data?.transactionId ?? null;
  const noticeNeedsRunNow =
    (activeNotice?.type ?? "").toLowerCase() === "salary_received" &&
    activeNotice?.data?.autoSplit === false;

  return (
    <section className="hero-gradient relative w-full overflow-hidden text-white lg:h-[341px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(60% 90% at 56% 78%, rgba(20, 121, 200, 0.22) 0%, rgba(10, 32, 54, 0.14) 44%, rgba(2, 6, 13, 0) 75%)",
        }}
      />
      <div className="relative mx-auto flex h-full max-w-[1440px] flex-col justify-between gap-6 px-4 py-7 sm:px-6 lg:block lg:px-9 lg:py-0">
        <div className="space-y-1.5 lg:absolute lg:bottom-[22px] lg:left-9">
          <h1 className="text-page-title text-white">
            {getGreeting()}, {firstName}!
          </h1>
          <p className="text-body text-slate-300">
            {new Intl.DateTimeFormat("en-NG", {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            }).format(new Date())}
          </p>
        </div>

        <div className="flex w-full flex-col justify-between rounded-card border border-white/15 bg-white/[0.06] p-5 text-body backdrop-blur-md lg:absolute lg:bottom-0 lg:left-1/2 lg:h-[250px] lg:w-[328px] lg:-translate-x-1/2 lg:rounded-b-none lg:border-b-0">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-caption font-medium text-white">
              <Bell className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
              Notification
            </span>
            <Link
              href="/notifications"
              className="inline-flex items-center gap-0.5 text-caption font-medium text-sky-300 hover:underline"
            >
              View
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="my-auto space-y-2 py-2">
            <p className="line-clamp-4 text-body text-slate-100">
              {activeNotice
                ? formatNotificationText(activeNotice.body, activeNotice.message, activeNotice.title)
                : "No notifications yet. Salary credits and split updates appear here."}
            </p>
            {(noticeTxId || (noticeNeedsRunNow && canRunNow)) ? (
              <div className="flex flex-wrap items-center gap-3">
                {noticeTxId ? (
                  <Link
                    href={`/transactions?transactionId=${encodeURIComponent(noticeTxId)}`}
                    className="text-caption font-medium text-sky-300 hover:underline"
                  >
                    View transaction
                  </Link>
                ) : null}
                {noticeNeedsRunNow && canRunNow ? (
                  <button
                    type="button"
                    onClick={onOpenRunNow}
                    className="inline-flex min-h-[24px] items-center gap-1 text-caption font-medium text-sky-300 hover:underline"
                  >
                    Run Now
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {notices.length > 1 ? (
            <div className="flex items-center justify-center gap-1.5" role="group" aria-label="Notification selector">
              {notices.slice(0, 4).map((notice, idx) => (
                <button
                  key={notice.id}
                  type="button"
                  aria-label={`Show notification ${idx + 1} of ${Math.min(notices.length, 4)}`}
                  aria-pressed={idx === safeNoticeIdx}
                  onClick={() => setActiveNoticeIdx(idx)}
                  className={cn(
                    "h-1.5 rounded-pill transition-all",
                    idx === safeNoticeIdx ? "w-6 bg-primary" : "w-2.5 bg-white/30 hover:bg-white/50",
                  )}
                />
              ))}
            </div>
          ) : (
            <div className="h-1.5" aria-hidden="true" />
          )}
        </div>

        <div className="flex flex-col items-start gap-1.5 lg:absolute lg:bottom-[14px] lg:right-9 lg:items-end">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="md"
              loading={exporting}
              loadingText="Exporting…"
              onClick={() => void handleExport()}
              className="border-white/25 bg-white/[0.08] text-white hover:bg-white/[0.16]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export
            </Button>
            <Button size="md" onClick={onOpenWalletModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Wallet
            </Button>
            <Button
              size="md"
              variant="secondary"
              aria-disabled={!canRunNow}
              aria-describedby={!canRunNow && runNowDisabledReason ? "dashboard-run-now-reason" : undefined}
              title={runNowDisabledReason}
              onClick={() => {
                if (!canRunNow) return;
                onOpenRunNow();
              }}
              className="border border-white/20 bg-white/15 text-white hover:bg-white/25"
            >
              {!kycOk ? (
                <Lock className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
              Run Now
            </Button>
          </div>
          {!canRunNow && runNowDisabledReason ? (
            <p id="dashboard-run-now-reason" className="text-caption text-slate-300 lg:text-right">
              {runNowDisabledReason}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
