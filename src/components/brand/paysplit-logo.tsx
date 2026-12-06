import Image from "next/image";
import { cn } from "@/lib/utils/cn";

export function PaySplitMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 30 30"
      fill="none"
      aria-hidden="true"
      className={cn("h-8 w-8 shrink-0 text-ink", className)}
    >
      <path
        d="M21.275 3.6C20.675 3 19.475 2.5 18.625 2.5H11.375C10.525 2.5 9.325 3 8.725 3.6L3.6 8.725C3 9.325 2.5 10.525 2.5 11.375V18.625C2.5 19.475 3 20.675 3.6 21.275L5.5125 23.1875L23.1875 5.5125L21.275 3.6Z"
        fill="currentColor"
      />
      <path
        d="M26.3999 8.7249L24.5124 6.8374L6.8374 24.5124L8.7249 26.3999C9.3249 26.9999 10.5249 27.4999 11.3749 27.4999H18.6249C19.4749 27.4999 20.6749 26.9999 21.2749 26.3999L26.3999 21.2749C26.9999 20.6749 27.4999 19.4749 27.4999 18.6249V11.3749C27.4999 10.5249 26.9999 9.3249 26.3999 8.7249Z"
        fill="currentColor"
      />
      <path
        d="M3.1127 25.5875C2.7502 25.95 2.7502 26.55 3.1127 26.9125C3.3002 27.1 3.5377 27.1875 3.7752 27.1875C4.0127 27.1875 4.2502 27.1 4.4377 26.9125L6.8377 24.5125L5.5127 23.1875L3.1127 25.5875Z"
        fill="currentColor"
      />
      <path
        d="M26.9125 4.43745C27.275 4.07495 27.275 3.47495 26.9125 3.11245C26.55 2.74995 25.95 2.74995 25.5875 3.11245L23.1875 5.51245L24.5125 6.83745L26.9125 4.43745Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function PaySplitLogo({
  variant = "dark",
  className,
}: {
  variant?: "dark" | "light";
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-sans text-modal-title font-medium tracking-tight", className)}>
      <Image
        src="/logo.svg"
        alt=""
        width={30}
        height={30}
        unoptimized
        aria-hidden="true"
        className="h-[30px] w-[30px] shrink-0"
      />
      <span className={variant === "light" ? "text-white" : "text-text-primary"}>PaySplit</span>
    </span>
  );
}
