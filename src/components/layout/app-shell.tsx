"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Check,
  Copy,
  Loader2,
  LogOut,
  Menu,
  Search,
  Settings,
  User as UserIcon,
  X,
} from "lucide-react";
import { PaySplitLogo } from "@/components/brand/paysplit-logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { useSession } from "@/context/session-context";
import { useNavigationFeedback } from "@/context/navigation-feedback-context";
import { apiRequest } from "@/lib/api/client";
import { queryKeys, useNotifications, useSalaryAccount } from "@/lib/api/hooks";
import { formatNotificationText } from "@/lib/api/formatters";
import { cn } from "@/lib/utils/cn";
import { maskIdentifier, normalizeKycStatusLabel } from "@/lib/utils/mask";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/transactions", label: "Transactions" },
  { href: "/destinations", label: "Destinations" },
  { href: "/split-rules", label: "Split Rules" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, onboarding, logout } = useSession();
  const { pendingHref, startNavigation } = useNavigationFeedback();
  const [isNavPending, startNavTransition] = React.useTransition();
  const [clickedNavHref, setClickedNavHref] = React.useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [signOutOpen, setSignOutOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [copiedAccount, setCopiedAccount] = React.useState(false);

  React.useEffect(() => {
    setClickedNavHref(null);
  }, [pathname]);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0 ||
      pathname === href
    ) {
      return;
    }
    e.preventDefault();
    setClickedNavHref(href);
    startNavigation(href);
    startNavTransition(() => {
      router.push(href);
    });
  };

  const salaryAccountQuery = useSalaryAccount();
  const notificationsQuery = useNotifications({ page: 1, limit: 5 });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiRequest("/notifications/read-all", { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const firstName = user?.firstName ?? "Account";
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "PaySplit User";
  const kycStatus = String(user?.kycStatus ?? onboarding?.kycStatus ?? "not_started");
  const tierLabel = user?.tier ? `Tier ${user.tier}` : "Tier 1";
  const salaryAccount = salaryAccountQuery.data;
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  const handleCopyAccount = async () => {
    if (!salaryAccount?.accountNumber) return;
    await navigator.clipboard.writeText(salaryAccount.accountNumber).catch(() => undefined);
    setCopiedAccount(true);
    window.setTimeout(() => setCopiedAccount(false), 2000);
  };

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-container items-center justify-between gap-4 px-4 sm:px-6 md:grid md:grid-cols-[1fr_auto_1fr]">
          <Link href="/dashboard" className="justify-self-start rounded-control">
            <PaySplitLogo />
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center justify-self-center gap-6 md:flex">
            {NAV_ITEMS.map((item) => {
              const isActive =
                pathname === item.href ||
                pathname.startsWith(`${item.href}/`) ||
                (item.href === "/split-rules" && pathname.startsWith("/split-runs"));
              const isTabPending =
                !isActive &&
                ((isNavPending && clickedNavHref === item.href) || pendingHref === item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  aria-busy={isTabPending || undefined}
                  onClick={(e) => handleNavClick(e, item.href)}
                  className={cn(
                    "relative inline-flex h-16 items-center gap-1.5 px-2 text-button transition-colors",
                    isActive
                      ? "font-medium text-text-primary"
                      : isTabPending
                        ? "font-medium text-primary-text"
                        : "font-normal text-text-secondary hover:text-text-primary",
                  )}
                >
                  {isTabPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
                  ) : null}
                  {item.label}
                  {isActive || isTabPending ? (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute bottom-0 left-0 right-0 h-0.5",
                        isActive ? "bg-primary" : "bg-primary/60",
                      )}
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center justify-self-end gap-2.5">
            <Link
              href="/transactions"
              aria-label="Search transactions"
              className="inline-flex h-10 w-10 min-h-[24px] min-w-[24px] items-center justify-center rounded-control border border-border bg-surface text-text-secondary hover:bg-background hover:text-text-primary"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </Link>

            <PopoverPrimitive.Root>
              <PopoverPrimitive.Trigger asChild>
                <button
                  type="button"
                  aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
                  className="relative inline-flex h-10 w-10 min-h-[24px] min-w-[24px] items-center justify-center rounded-control border border-border bg-surface text-text-secondary hover:bg-background hover:text-text-primary"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 ? (
                    <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-pill bg-status-error px-1 text-badge text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  ) : null}
                </button>
              </PopoverPrimitive.Trigger>
              <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                  align="end"
                  sideOffset={8}
                  className="z-50 w-80 rounded-card border border-border bg-surface p-4 shadow-modal"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-card-title text-text-primary">Notifications</h2>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => markAllReadMutation.mutate()}
                        className="text-button-sm text-primary-text hover:underline"
                      >
                        Mark all read
                      </button>
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    {(notificationsQuery.data?.items ?? []).length === 0 ? (
                      <p className="py-4 text-center text-caption text-text-secondary">
                        No notifications yet.
                      </p>
                    ) : (
                      (notificationsQuery.data?.items ?? []).map((n) => {
                        const isRead = Boolean(n.read ?? n.isRead);
                        const txId = n.data?.transactionId;
                        const needsManualRun =
                          (n.type ?? "").toLowerCase() === "salary_received" &&
                          n.data?.autoSplit === false;
                        return (
                          <div
                            key={n.id}
                            className={cn(
                              "rounded-control border p-2.5 text-caption",
                              isRead ? "border-border bg-surface" : "border-sky-200 bg-primary-tint/50",
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-label text-text-primary">{n.title ?? "Update"}</p>
                              {!isRead ? (
                                <button
                                  type="button"
                                  aria-label="Mark notification as read"
                                  onClick={() => markReadMutation.mutate(n.id)}
                                  className="text-button-sm text-primary-text hover:underline"
                                >
                                  Read
                                </button>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-text-secondary">
                              {formatNotificationText(n.body, n.message, n.title)}
                            </p>
                            {(txId || needsManualRun) ? (
                              <div className="mt-2 flex flex-wrap items-center gap-3">
                                {txId ? (
                                  <Link
                                    href={`/transactions?transactionId=${encodeURIComponent(txId)}`}
                                    className="text-button-sm font-medium text-primary-text hover:underline"
                                  >
                                    View transaction
                                  </Link>
                                ) : null}
                                {needsManualRun ? (
                                  <Link
                                    href="/split-rules?action=run-now"
                                    className="text-button-sm font-medium text-primary-text hover:underline"
                                  >
                                    Run Now
                                  </Link>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className="mt-3 border-t border-border pt-2.5 text-center">
                    <Link
                      href="/notifications"
                      className="text-button-sm text-primary-text hover:underline"
                    >
                      View all notifications
                    </Link>
                  </div>
                </PopoverPrimitive.Content>
              </PopoverPrimitive.Portal>
            </PopoverPrimitive.Root>

            <PopoverPrimitive.Root>
              <PopoverPrimitive.Trigger asChild>
                <button
                  type="button"
                  aria-label="Open account menu"
                  className="inline-flex h-10 items-center gap-2 rounded-control border border-border bg-surface px-2.5 text-button-sm text-text-primary hover:bg-background"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-tint text-primary-text">
                    <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="hidden sm:inline">{firstName}</span>
                </button>
              </PopoverPrimitive.Trigger>
              <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                  align="end"
                  sideOffset={8}
                  className="z-50 w-72 rounded-card border border-border bg-surface p-4 shadow-modal"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <p className="text-card-title text-text-primary">{fullName}</p>
                      <p className="text-caption text-text-secondary">{tierLabel}</p>
                    </div>
                    <StatusBadge status={kycStatus} labelOverride={normalizeKycStatusLabel(kycStatus)} />
                  </div>

                  <div className="my-3 rounded-control border border-border bg-background p-3 text-caption">
                    {salaryAccount?.accountNumber ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-text-secondary">Account Number</span>
                          <button
                            type="button"
                            aria-label="Copy salary account number"
                            onClick={handleCopyAccount}
                            className="inline-flex items-center gap-1 text-button-sm text-primary-text hover:underline"
                          >
                            {copiedAccount ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                        <p className="tabular-nums text-card-title text-text-primary">
                          {maskIdentifier(salaryAccount.accountNumber, 4)}
                        </p>
                        <p className="text-text-secondary">
                          {salaryAccount.accountName ?? fullName} · {salaryAccount.bankName ?? "Virtual Bank"}
                        </p>
                      </div>
                    ) : (
                      <p className="text-text-secondary">
                        Salary account status: {normalizeKycStatusLabel(salaryAccount?.status ?? kycStatus)}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setSignOutOpen(true)}
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Log Out
                    </Button>
                    <Button asChild size="sm" className="flex-1">
                      <Link href="/settings">
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                        View Profile
                      </Link>
                    </Button>
                  </div>
                </PopoverPrimitive.Content>
              </PopoverPrimitive.Portal>
            </PopoverPrimitive.Root>

            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 min-h-[24px] min-w-[24px] items-center justify-center rounded-control border border-border bg-surface text-text-primary md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-border bg-surface px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const isTabPending =
                  !isActive &&
                  ((isNavPending && clickedNavHref === item.href) || pendingHref === item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={(e) => {
                      setMobileMenuOpen(false);
                      handleNavClick(e, item.href);
                    }}
                    aria-current={isActive ? "page" : undefined}
                    aria-busy={isTabPending || undefined}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-control px-3 py-2.5 text-button",
                      isActive || isTabPending
                        ? "bg-primary-tint text-primary-text"
                        : "text-text-secondary hover:bg-background hover:text-text-primary",
                    )}
                  >
                    {isTabPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : null}
                    {item.label}
                  </Link>
                );
              })}
              <Link
                href="/settings"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-control px-3 py-2.5 text-button text-text-secondary hover:bg-background hover:text-text-primary"
              >
                Settings &amp; Profile
              </Link>
            </div>
          </nav>
        ) : null}
      </header>

      <main
        id="main-content"
        className={
          pathname === "/dashboard"
            ? "w-full pb-8"
            : "mx-auto max-w-container px-4 py-6 sm:px-6"
        }
      >
        {children}
      </main>

      <Dialog open={signOutOpen} onOpenChange={setSignOutOpen}>
        <DialogContent
          title="Sign out of PaySplit?"
          description="You will need to sign in again to access your PaySplit account."
          className="max-w-sm"
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSignOutOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={signingOut}
              loadingText="Signing out…"
              onClick={() => {
                setSigningOut(true);
                void queryClient.cancelQueries({ queryKey: queryKeys.profile });
                void logout().finally(() => {
                  setSigningOut(false);
                  setSignOutOpen(false);
                });
              }}
            >
              Sign out
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
