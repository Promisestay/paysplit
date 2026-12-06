"use client";

import * as React from "react";
import { cn } from "@/lib/utils/cn";

export function OtpInput({
  value,
  onChange,
  length = 6,
  label = "6-digit verification code",
  hasError = false,
  disabled = false,
}: {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  label?: string;
  hasError?: boolean;
  disabled?: boolean;
}) {
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? "");

  const updateDigit = (idx: number, char: string) => {
    const clean = char.replace(/\D/g, "");
    if (!clean) {
      const next = digits.map((d, i) => (i === idx ? "" : d)).join("");
      onChange(next);
      return;
    }

    if (clean.length > 1) {
      const sliced = clean.slice(0, length);
      onChange(sliced);
      const focusIdx = Math.min(sliced.length - 1, length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const nextArr = [...digits];
    nextArr[idx] = clean;
    onChange(nextArr.join(""));
    if (idx < length - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      e.preventDefault();
      const nextArr = [...digits];
      nextArr[idx - 1] = "";
      onChange(nextArr.join(""));
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < length - 1) {
      e.preventDefault();
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const targetIdx = Math.min(pasted.length - 1, length - 1);
    inputRefs.current[targetIdx]?.focus();
  };

  return (
    <div role="group" aria-label={label} className="flex items-center justify-center gap-1.5 sm:gap-3">
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${idx + 1} of ${length}`}
          aria-invalid={hasError || undefined}
          maxLength={length}
          disabled={disabled}
          value={digit}
          onChange={(e) => updateDigit(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          className={cn(
            "h-11 w-10 rounded-control border bg-surface text-center text-modal-title tabular-nums text-text-primary focus:border-primary-text focus:outline-none focus:ring-2 focus:ring-primary/25 sm:h-14 sm:w-14",
            hasError ? "border-status-error" : "border-border",
          )}
        />
      ))}
    </div>
  );
}
