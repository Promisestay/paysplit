"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionProvider } from "@/context/session-context";
import { NavigationFeedbackProvider } from "@/context/navigation-feedback-context";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: (failureCount, error) => {
              if (
                typeof error === "object" &&
                error !== null &&
                "statusCode" in error &&
                typeof (error as { statusCode: unknown }).statusCode === "number"
              ) {
                const status = (error as { statusCode: number }).statusCode;
                if (status >= 400 && status < 500) return false;
              }
              return failureCount < 1;
            },
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <NavigationFeedbackProvider>
        <SessionProvider>{children}</SessionProvider>
      </NavigationFeedbackProvider>
    </QueryClientProvider>
  );
}
