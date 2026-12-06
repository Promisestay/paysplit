"use client";

import * as React from "react";
import { ErrorState } from "@/components/ui/error-state";
import { normalizeError } from "@/lib/api/error-normalizer";

interface SectionErrorBoundaryProps {
  children: React.ReactNode;
  sectionLabel?: string;
}

interface SectionErrorBoundaryState {
  error: Error | null;
}

export class SectionErrorBoundary extends React.Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  constructor(props: SectionErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): SectionErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (process.env.NODE_ENV !== "production") {
      console.error(
        `[PaySplit section error${this.props.sectionLabel ? `: ${this.props.sectionLabel}` : ""}]`,
        error,
        info.componentStack,
      );
    }
  }

  reset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <ErrorState
          error={normalizeError(this.state.error)}
          onRetry={this.reset}
        />
      );
    }
    return this.props.children;
  }
}
