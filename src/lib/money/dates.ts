export function daysInMonth(year: number, monthIndexZeroBased: number): number {
  return new Date(Date.UTC(year, monthIndexZeroBased + 1, 0)).getUTCDate();
}

export function resolveExpectedDateForMonth(
  paydayDay: number,
  year: number,
  monthIndexZeroBased: number,
): Date {
  const clampedTarget = Math.max(1, Math.min(31, Math.trunc(paydayDay)));
  const maxDay = daysInMonth(year, monthIndexZeroBased);
  const resolvedDay = Math.min(clampedTarget, maxDay);
  return new Date(Date.UTC(year, monthIndexZeroBased, resolvedDay));
}

export function getNextExpectedSalaryDate(paydayDay: number, referenceDate = new Date()): Date {
  const lagosParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(referenceDate);

  const year = Number(lagosParts.find((p) => p.type === "year")?.value ?? referenceDate.getUTCFullYear());
  const month =
    Number(lagosParts.find((p) => p.type === "month")?.value ?? referenceDate.getUTCMonth() + 1) - 1;
  const day = Number(lagosParts.find((p) => p.type === "day")?.value ?? referenceDate.getUTCDate());

  const thisMonthExpected = resolveExpectedDateForMonth(paydayDay, year, month);
  if (day <= thisMonthExpected.getUTCDate()) {
    return thisMonthExpected;
  }

  const nextMonth = month === 11 ? 0 : month + 1;
  const nextYear = month === 11 ? year + 1 : year;
  return resolveExpectedDateForMonth(paydayDay, nextYear, nextMonth);
}

export function isSalaryStillAwaited(
  paydayDay: number | null | undefined,
  lastConfirmedSalaryIso?: string | null,
  referenceDate = new Date(),
): boolean {
  if (!paydayDay) return false;

  const lagosParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(referenceDate);

  const year = Number(lagosParts.find((p) => p.type === "year")?.value ?? referenceDate.getUTCFullYear());
  const month =
    Number(lagosParts.find((p) => p.type === "month")?.value ?? referenceDate.getUTCMonth() + 1) - 1;
  const day = Number(lagosParts.find((p) => p.type === "day")?.value ?? referenceDate.getUTCDate());

  const thisMonthExpected = resolveExpectedDateForMonth(paydayDay, year, month);
  if (day <= thisMonthExpected.getUTCDate()) {
    return false;
  }

  if (!lastConfirmedSalaryIso) {
    return true;
  }

  const lastSalaryDate = new Date(lastConfirmedSalaryIso);
  if (Number.isNaN(lastSalaryDate.getTime())) {
    return true;
  }

  const lastParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(lastSalaryDate);
  const lastYear = Number(lastParts.find((p) => p.type === "year")?.value ?? 0);
  const lastMonth = Number(lastParts.find((p) => p.type === "month")?.value ?? 0) - 1;

  return !(lastYear === year && lastMonth === month);
}

export function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export function formatUtcDateLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

const SHORT_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatLocalDateTimeLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const day = date.getDate();
  const month = SHORT_MONTH_NAMES[date.getMonth()] ?? "";
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hours}:${minutes}`;
}
