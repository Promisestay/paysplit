"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";

interface NavigationFeedbackContextValue {
  isNavigating: boolean;
  pendingHref: string | null;
  startNavigation: (href: string, labelOverride?: string) => void;
  announce: (message: string) => void;
}

const NavigationFeedbackContext = React.createContext<NavigationFeedbackContextValue | null>(null);

function resolvePageLabel(pathOrHref: string): string {
  const path = pathOrHref.split("?")[0]?.split("#")[0] ?? "/";
  if (path === "/") return "Home";
  if (path === "/dashboard") return "Dashboard";
  if (path === "/transactions") return "Transactions";
  if (path === "/destinations") return "Destinations";
  if (path.startsWith("/destinations/wallets/")) return "Wallet Details";
  if (path.startsWith("/destinations/beneficiaries/")) return "Beneficiary Details";
  if (path === "/split-rules") return "Split Rules";
  if (path.startsWith("/split-rules/")) return "Split Rule Details";
  if (path.startsWith("/split-runs/")) return "Split Execution Details";
  if (path === "/settings") return "Settings";
  if (path === "/notifications") return "Notifications";
  if (path === "/onboarding/kyc") return "KYC Verification";
  if (path === "/login") return "Sign In";
  if (path === "/signup") return "Sign Up";
  if (path === "/forgot-password") return "Reset Password";
  return "Page";
}

function NavigationRouteObserver({
  onRouteSettled,
}: {
  onRouteSettled: (pathname: string) => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const key = `${pathname}?${searchParams.toString()}`;

  React.useEffect(() => {
    onRouteSettled(pathname);
  }, [key, pathname, onRouteSettled]);

  return null;
}

export function NavigationFeedbackProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isNavigating, setIsNavigating] = React.useState(false);
  const [barVisible, setBarVisible] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);
  const [announcement, setAnnouncement] = React.useState("");

  const navigatingRef = React.useRef(false);
  const activeTargetRef = React.useRef<string | null>(null);
  const delayTimerRef = React.useRef<number | null>(null);
  const trickleTimerRef = React.useRef<number | null>(null);
  const finishTimerRef = React.useRef<number | null>(null);
  const targetLabelRef = React.useRef("Page");

  const clearAllTimers = React.useCallback(() => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (trickleTimerRef.current !== null) {
      window.clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  }, []);

  const announce = React.useCallback((message: string) => {
    setAnnouncement("");
    window.requestAnimationFrame(() => {
      setAnnouncement(message);
    });
  }, []);

  const startNavigation = React.useCallback(
    (href: string, labelOverride?: string) => {
      const targetPath = href.split("#")[0] ?? href;
      const currentPath = pathname;
      if (targetPath === currentPath || href.startsWith("#")) return;
      if (navigatingRef.current && activeTargetRef.current === targetPath) return;

      clearAllTimers();
      navigatingRef.current = true;
      activeTargetRef.current = targetPath;
      const label = labelOverride ?? resolvePageLabel(href);
      targetLabelRef.current = label;
      setIsNavigating(true);
      setPendingHref(targetPath.split("?")[0] ?? targetPath);
      announce(`Loading ${label}`);

      delayTimerRef.current = window.setTimeout(() => {
        setBarVisible(true);
        setProgress(24);
        trickleTimerRef.current = window.setInterval(() => {
          setProgress((prev) => {
            if (prev >= 86) return prev;
            return Math.min(86, prev + Math.max(3, Math.round((90 - prev) * 0.2)));
          });
        }, 250);
      }, 150);

      finishTimerRef.current = window.setTimeout(() => {
        navigatingRef.current = false;
        activeTargetRef.current = null;
        clearAllTimers();
        setBarVisible(false);
        setIsNavigating(false);
        setPendingHref(null);
        setProgress(0);
      }, 15000);
    },
    [announce, clearAllTimers, pathname],
  );

  const handleRouteSettled = React.useCallback(
    (settledPathname: string) => {
      if (!navigatingRef.current) return;
      navigatingRef.current = false;
      activeTargetRef.current = null;
      clearAllTimers();
      setIsNavigating(false);
      setPendingHref(null);
      announce(`Loaded ${resolvePageLabel(settledPathname)}`);

      setBarVisible((wasVisible) => {
        if (!wasVisible) {
          setProgress(0);
          return false;
        }
        setProgress(100);
        finishTimerRef.current = window.setTimeout(() => {
          setBarVisible(false);
          setProgress(0);
        }, 180);
        return true;
      });
    },
    [announce, clearAllTimers],
  );

  React.useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
        return;
      }
      try {
        const url = new URL(anchor.href, window.location.origin);
        if (url.origin !== window.location.origin) return;
        const nextPathAndQuery = `${url.pathname}${url.search}`;
        if (url.pathname === window.location.pathname && url.search === window.location.search) {
          return;
        }
        startNavigation(nextPathAndQuery);
      } catch {}
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [startNavigation]);

  React.useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  const value = React.useMemo<NavigationFeedbackContextValue>(
    () => ({
      isNavigating,
      pendingHref,
      startNavigation,
      announce,
    }),
    [isNavigating, pendingHref, startNavigation, announce],
  );

  return (
    <NavigationFeedbackContext.Provider value={value}>
      <React.Suspense fallback={null}>
        <NavigationRouteObserver onRouteSettled={handleRouteSettled} />
      </React.Suspense>

      {barVisible ? (
        <div
          role="progressbar"
          aria-label="Page navigation progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] bg-[#1E293B]"
        >
          <div
            className="h-full bg-[#33A7F5] transition-[width] duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
      ) : null}

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      {children}
    </NavigationFeedbackContext.Provider>
  );
}

export function useNavigationFeedback() {
  const ctx = React.useContext(NavigationFeedbackContext);
  if (!ctx) {
    return {
      isNavigating: false,
      pendingHref: null,
      startNavigation: () => undefined,
      announce: () => undefined,
    };
  }
  return ctx;
}
