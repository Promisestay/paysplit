"use client";

import * as React from "react";
import { useNavigationFeedback } from "@/context/navigation-feedback-context";
import { cn } from "@/lib/utils/cn";

export function useSlowLoading(isPending: boolean, delayMs = 5000): boolean {
  const [isSlow, setIsSlow] = React.useState(false);
  const { announce } = useNavigationFeedback();

  React.useEffect(() => {
    if (!isPending) {
      setIsSlow(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsSlow(true);
      announce("Still working, this is taking longer than usual");
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isPending, delayMs, announce]);

  return isSlow;
}

export function SlowRequestMessage({
  visible,
  className,
}: {
  visible: boolean;
  className?: string;
}) {
  if (!visible) return null;
  return React.createElement(
    "p",
    { className: cn("text-caption font-medium text-text-secondary", className) },
    "Still working, this is taking longer than usual",
  );
}
