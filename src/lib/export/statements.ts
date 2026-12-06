import { apiBlobRequest } from "@/lib/api/client";
import { toQueryString } from "@/lib/api/hooks";
import {
  formatCategory,
  formatDestination,
  formatSource,
  formatTransactionType,
} from "@/lib/api/formatters";
import { formatNgn } from "@/lib/money/kobo";
import { z } from "zod";
import { TransactionSchema } from "@/lib/api/schemas/common";

type TxRecord = z.infer<typeof TransactionSchema>;

let cachedFontBase64: string | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadNotoFontBase64(): Promise<string | null> {
  if (cachedFontBase64) return cachedFontBase64;
  try {
    const response = await fetch("/fonts/NotoSans-Regular.ttf");
    if (!response.ok) return null;
    const buf = await response.arrayBuffer();
    cachedFontBase64 = arrayBufferToBase64(buf);
    return cachedFontBase64;
  } catch {
    return null;
  }
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadCsvStatement(
  filters: Record<string, string | number | undefined>,
): Promise<void> {
  const { blob, filename } = await apiBlobRequest(`/transactions/export${toQueryString(filters)}`);
  triggerBlobDownload(blob, filename ?? `paysplit-statement-${new Date().toISOString().slice(0, 10)}.csv`);
}

export async function downloadTransactionReceiptPdf(tx: TxRecord): Promise<void> {
  const [{ jsPDF }, fontBase64] = await Promise.all([import("jspdf"), loadNotoFontBase64()]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  if (fontBase64) {
    doc.addFileToVFS("NotoSans-Regular.ttf", fontBase64);
    doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
    doc.setFont("NotoSans", "normal");
  }

  const amountKobo = tx.signedAmount ?? tx.amount ?? 0;
  const reference = tx.reference ?? tx.id;
  const destination = formatDestination(
    tx.destination,
    tx.destinationName,
    tx.description ?? "—",
  );
  const source = formatSource(tx.source, tx.title ?? "PaySplit Salary Account");
  const category = formatCategory(tx.category, tx.categoryName, "—");
  const dateLabel = tx.createdAt ? new Date(tx.createdAt).toLocaleString("en-NG") : "—";

  doc.setFillColor(10, 15, 26);
  doc.rect(0, 0, 595, 92, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.text("PaySplit Transaction Receipt", 40, 48);
  doc.setFontSize(10);
  doc.text(`Reference: ${reference}`, 40, 70);

  doc.setTextColor(17, 17, 17);
  doc.setFontSize(26);
  doc.text(formatNgn(amountKobo, { signed: true, forceDecimals: true }), 40, 145);
  doc.setFontSize(11);
  doc.setTextColor(107, 114, 128);
  doc.text(`Status: ${tx.status.toUpperCase()}`, 40, 168);

  const rows: Array<[string, string]> = [
    ["Transaction Reference", reference],
    ["Transaction Type", formatTransactionType(tx.type)],
    ["Category", category],
    ["Source", source],
    ["Destination", destination],
    ["Date & Time", dateLabel],
    ["Provider Reference", tx.providerReference ?? "—"],
  ];

  if (typeof tx.fee === "number") {
    rows.push(["Fee", formatNgn(tx.fee)]);
  }
  if (tx.narration) {
    rows.push(["Narration", tx.narration]);
  }

  let y = 210;
  for (const [label, value] of rows) {
    doc.setFontSize(10);
    doc.setTextColor(107, 114, 128);
    doc.text(label, 40, y);
    doc.setTextColor(17, 17, 17);
    doc.text(String(value), 220, y);
    doc.setDrawColor(229, 231, 235);
    doc.line(40, y + 10, 555, y + 10);
    y += 32;
  }

  const blob = doc.output("blob");
  triggerBlobDownload(blob, `paysplit-receipt-${reference}.pdf`);
}

export async function downloadPdfStatement(
  transactions: TxRecord[],
  periodLabel: string,
): Promise<void> {
  const [{ jsPDF }, autoTableMod, fontBase64] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    loadNotoFontBase64(),
  ]);

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  if (fontBase64) {
    doc.addFileToVFS("NotoSans-Regular.ttf", fontBase64);
    doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
    doc.setFont("NotoSans", "normal");
  }

  const totalCredits = transactions.reduce((sum, tx) => {
    const val = tx.signedAmount ?? tx.amount ?? 0;
    return val > 0 && tx.status.toLowerCase() === "success" ? sum + val : sum;
  }, 0);
  const totalDebits = transactions.reduce((sum, tx) => {
    const val = tx.signedAmount ?? tx.amount ?? 0;
    return val < 0 && tx.status.toLowerCase() === "success" ? sum + Math.abs(val) : sum;
  }, 0);

  doc.setFontSize(18);
  doc.setTextColor(17, 17, 17);
  doc.text("PaySplit Account Statement", 40, 44);
  doc.setFontSize(10);
  doc.setTextColor(107, 114, 128);
  doc.text(`Period: ${periodLabel}`, 40, 62);
  doc.text(
    `Confirmed Credits: ${formatNgn(totalCredits)}   |   Confirmed Outflows: ${formatNgn(totalDebits)}   |   Entries: ${transactions.length}`,
    40,
    78,
  );

  const autoTable = autoTableMod.default;
  autoTable(doc, {
    startY: 96,
    styles: {
      font: fontBase64 ? "NotoSans" : "helvetica",
      fontSize: 8.5,
      cellPadding: 6,
    },
    headStyles: {
      fillColor: [15, 15, 16],
      textColor: [255, 255, 255],
    },
    head: [["Reference", "Destination / Description", "Type", "Date", "Status", "Amount"]],
    body: transactions.map((tx) => [
      tx.reference ?? tx.id.slice(0, 12),
      formatDestination(tx.destination, tx.destinationName, tx.title ?? tx.description ?? "—"),
      formatTransactionType(tx.type),
      tx.createdAt ? new Date(tx.createdAt).toLocaleDateString("en-NG") : "—",
      tx.status,
      formatNgn(tx.signedAmount ?? tx.amount ?? 0, { signed: true, forceDecimals: true }),
    ]),
  });

  const blob = doc.output("blob");
  triggerBlobDownload(blob, `paysplit-statement-${new Date().toISOString().slice(0, 10)}.pdf`);
}
