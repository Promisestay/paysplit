import { formatNgn } from "@/lib/money/kobo";
import { cn } from "@/lib/utils/cn";

export function MoneyAmount({
  kobo,
  signed,
  forceDecimals,
  className,
}: {
  kobo: number | null | undefined;
  signed?: boolean;
  forceDecimals?: boolean;
  className?: string;
}) {
  if (typeof kobo !== "number" || !Number.isFinite(kobo)) {
    return (
      <span className={cn("text-text-secondary", className)}>
        <span aria-hidden="true">—</span>
        <span className="sr-only">not available</span>
      </span>
    );
  }

  return (
    <span className={className}>
      {formatNgn(kobo, { signed, forceDecimals })}
    </span>
  );
}
