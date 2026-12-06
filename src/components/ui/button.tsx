import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type ButtonVariant = "primary" | "dark" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
  loading?: boolean;
  loadingText?: string;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary-text disabled:bg-primary/50",
  dark: "bg-ink text-white hover:bg-ink/90 disabled:bg-ink/50",
  secondary: "bg-primary-tint text-primary-text hover:bg-primary-tint/80",
  outline:
    "border border-border bg-surface text-text-primary hover:bg-background disabled:text-text-secondary",
  ghost: "bg-transparent text-text-primary hover:bg-background",
  danger: "bg-status-error text-white hover:bg-red-700 disabled:bg-red-300",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 min-w-[24px] px-3 text-button-sm rounded-control",
  md: "h-10 min-w-[24px] px-4 text-button rounded-control",
  lg: "h-11 min-w-[24px] px-5 text-button rounded-control",
  icon: "h-9 w-9 min-h-[24px] min-w-[24px] rounded-control p-0",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      asChild = false,
      loading = false,
      loadingText,
      disabled,
      children,
      type = "button",
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    const isDisabled = Boolean(disabled || loading);

    if (asChild) {
      return (
        <Comp
          ref={ref}
          className={cn(
            "inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
            variantClasses[variant],
            sizeClasses[size],
            className,
          )}
          {...props}
        >
          {children}
        </Comp>
      );
    }

    return (
      <Comp
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          "inline-flex items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-[disabled=true]:cursor-not-allowed aria-[disabled=true]:opacity-60",
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {loading ? (
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        ) : null}
        {loading && loadingText ? loadingText : children}
      </Comp>
    );
  },
);

Button.displayName = "Button";
