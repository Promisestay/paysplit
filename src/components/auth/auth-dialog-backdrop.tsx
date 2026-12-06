"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { useNavigationFeedback } from "@/context/navigation-feedback-context";
import { cn } from "@/lib/utils/cn";

export interface AuthModalOptions {
  maxWidthClass?: string;
  hideClose?: boolean;
  lockClose?: boolean;
}

interface AuthDialogContextValue {
  setModalOptions: (options: AuthModalOptions) => void;
  closeToLanding: () => void;
}

const AuthDialogContext = React.createContext<AuthDialogContextValue | null>(null);

const DEFAULT_OPTIONS: AuthModalOptions = {
  maxWidthClass: "sm:max-w-[530px]",
  hideClose: false,
  lockClose: false,
};

export function useAuthDialog() {
  const ctx = React.useContext(AuthDialogContext);
  if (!ctx) {
    throw new Error("useAuthDialog must be used inside LandingBackdropWrapper");
  }
  return ctx;
}

function isAuthModalRoute(pathname: string) {
  return pathname === "/login" || pathname === "/signup" || pathname === "/forgot-password";
}

export function LandingBackdropWrapper({
  landing,
  children,
}: {
  landing: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { startNavigation } = useNavigationFeedback();
  const isAuthOpen = isAuthModalRoute(pathname);

  const landingRef = React.useRef<HTMLDivElement>(null);
  const lastTriggerRef = React.useRef<HTMLElement | null>(null);
  const wasOpenRef = React.useRef(isAuthOpen);
  const [modalOptions, setModalOptionsState] = React.useState<AuthModalOptions>(DEFAULT_OPTIONS);

  React.useEffect(() => {
    setModalOptionsState(DEFAULT_OPTIONS);
  }, [pathname]);

  React.useEffect(() => {
    const container = landingRef.current;
    if (container) {
      container.inert = isAuthOpen;
    }
    const html = document.documentElement;
    if (isAuthOpen) {
      const prevOverflow = html.style.overflow;
      html.style.overflow = "hidden";
      return () => {
        html.style.overflow = prevOverflow;
      };
    }
  }, [isAuthOpen]);

  const restoreFocusToTrigger = React.useCallback(() => {
    const container = landingRef.current;
    if (container) {
      container.inert = false;
      container.removeAttribute("aria-hidden");
    }
    const trigger = lastTriggerRef.current;
    lastTriggerRef.current = null;
    const fallback =
      container?.querySelector<HTMLElement>('[data-auth-trigger="login"]') ??
      document.getElementById("main-content");
    const target = trigger && trigger.isConnected ? trigger : fallback;
    if (target) {
      target.focus();
      window.requestAnimationFrame(() => {
        if (document.activeElement !== target && target.isConnected) {
          target.focus();
        }
      });
    }
  }, []);

  React.useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = isAuthOpen;
    if (wasOpen && !isAuthOpen) {
      restoreFocusToTrigger();
    }
  }, [isAuthOpen, restoreFocusToTrigger]);

  const closeToLanding = React.useCallback(() => {
    startNavigation("/");
    router.push("/");
  }, [router, startNavigation]);

  const setModalOptions = React.useCallback((options: AuthModalOptions) => {
    setModalOptionsState({ ...DEFAULT_OPTIONS, ...options });
  }, []);

  const contextValue = React.useMemo<AuthDialogContextValue>(
    () => ({ setModalOptions, closeToLanding }),
    [setModalOptions, closeToLanding],
  );

  const handleTriggerCapture = (e: React.SyntheticEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const triggerEl = target?.closest<HTMLElement>('[data-auth-trigger]');
    if (triggerEl) {
      lastTriggerRef.current = triggerEl;
    }
  };

  return (
    <AuthDialogContext.Provider value={contextValue}>
      <div
        ref={landingRef}
        inert={isAuthOpen}
        aria-hidden={isAuthOpen ? true : undefined}
        onClickCapture={handleTriggerCapture}
        onKeyDownCapture={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            handleTriggerCapture(e);
          }
        }}
        className={isAuthOpen ? "h-[100dvh] overflow-hidden" : undefined}
      >
        {landing}
      </div>

      <DialogPrimitive.Root
        open={isAuthOpen}
        onOpenChange={(open) => {
          if (!open && !modalOptions.lockClose) {
            closeToLanding();
          }
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="auth-modal-overlay fixed inset-0 z-50" />
          <DialogPrimitive.Content
            onEscapeKeyDown={(e) => {
              if (modalOptions.lockClose) {
                e.preventDefault();
              }
            }}
            onPointerDownOutside={(e) => {
              if (modalOptions.lockClose) {
                e.preventDefault();
              }
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              restoreFocusToTrigger();
            }}
            className={cn(
              "fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[20px] border border-border bg-surface p-5 shadow-modal focus:outline-none sm:p-8",
              modalOptions.maxWidthClass ?? "sm:max-w-[530px]",
            )}
          >
            {children}
            {!modalOptions.hideClose ? (
              <DialogPrimitive.Close
                aria-label="Close dialog"
                className="absolute right-4 top-4 inline-flex h-8 w-8 min-h-[24px] min-w-[24px] items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-background hover:text-text-primary sm:right-5 sm:top-5"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </DialogPrimitive.Close>
            ) : null}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </AuthDialogContext.Provider>
  );
}
