"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { registerUnauthorizedHandler } from "@/lib/api/client";
import {
  AuthSessionResponseSchema,
  parseLenient,
  type OnboardingSchema,
  type UserSchema,
} from "@/lib/api/schemas/common";
import { z } from "zod";

export type SessionUser = z.infer<typeof UserSchema>;
export type SessionOnboarding = z.infer<typeof OnboardingSchema>;

interface SessionContextValue {
  user: SessionUser | null;
  onboarding: SessionOnboarding | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  refreshSession: () => Promise<void>;
  setSessionData: (user: SessionUser | null, onboarding?: SessionOnboarding | null) => void;
  logout: () => Promise<void>;
}

const SessionContext = React.createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  const [user, setUser] = React.useState<SessionUser | null>(null);
  const [onboarding, setOnboarding] = React.useState<SessionOnboarding | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  const refreshSession = React.useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setOnboarding(null);
        return;
      }
      const raw = await res.json();
      const parsed = parseLenient(AuthSessionResponseSchema, raw, "auth.session");
      setUser(parsed.user ?? null);
      setOnboarding(parsed.onboarding ?? null);
    } catch {
      setUser(null);
      setOnboarding(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  React.useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null);
      setOnboarding(null);
      queryClient.clear();
      if (!pathname.startsWith("/login") && !pathname.startsWith("/signup") && pathname !== "/") {
        router.replace("/login?reason=session_expired");
      }
    });
  }, [pathname, queryClient, router]);

  const setSessionData = React.useCallback(
    (nextUser: SessionUser | null, nextOnboarding?: SessionOnboarding | null) => {
      setUser(nextUser);
      if (nextOnboarding !== undefined) {
        setOnboarding(nextOnboarding);
      }
      setIsLoading(false);
    },
    [],
  );

  const logout = React.useCallback(async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ portal: "customer" }),
      });
    } finally {
      setUser(null);
      setOnboarding(null);
      queryClient.clear();
      router.replace("/login");
    }
  }, [queryClient, router]);

  const value = React.useMemo<SessionContextValue>(
    () => ({
      user,
      onboarding,
      isLoading,
      isAuthenticated: Boolean(user),
      refreshSession,
      setSessionData,
      logout,
    }),
    [user, onboarding, isLoading, refreshSession, setSessionData, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = React.useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used inside SessionProvider");
  }
  return ctx;
}
