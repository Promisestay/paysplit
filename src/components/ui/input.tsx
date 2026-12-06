import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cn } from "@/lib/utils/cn";

export const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn("block text-label text-text-primary", className)}
    {...props}
  />
));

Label.displayName = "Label";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, hasError, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        "h-10 w-full rounded-control border bg-surface px-3 text-body text-text-primary placeholder:text-text-secondary focus:border-primary-text focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:bg-background disabled:text-text-secondary",
        hasError ? "border-status-error focus:border-status-error focus:ring-red-200" : "border-border",
        className,
      )}
      {...props}
    />
  ),
);

Input.displayName = "Input";

export interface FieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: (inputProps: { id: string; "aria-describedby"?: string; hasError: boolean }) => React.ReactNode;
}

export function Field({ id, label, required, hint, error, className, children }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {required ? (
          <span className="ml-0.5 text-status-error" aria-hidden="true">
            *
          </span>
        ) : null}
      </Label>
      {children({ id, "aria-describedby": describedBy, hasError: Boolean(error) })}
      {hint ? (
        <p id={hintId} className="text-caption text-text-secondary">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" aria-live="polite" className="text-label text-status-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
