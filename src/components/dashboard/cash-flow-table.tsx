"use client";

import { formatNgn } from "@/lib/money/kobo";
import type { CashFlowBucket } from "@/components/dashboard/cash-flow-helpers";

export function CashFlowTable({ rows }: { rows: CashFlowBucket[] }) {
  if (rows.length === 0) {
    return (
      <p className="py-12 text-center text-caption text-text-secondary">
        No cash-flow activity recorded in this window yet.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-table-cell">
        <thead className="border-b border-border text-table-header text-text-secondary">
          <tr>
            <th className="px-3 py-2">Period</th>
            <th className="px-3 py-2">Wallets</th>
            <th className="px-3 py-2">Beneficiaries</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="px-3 py-2 font-medium text-text-primary">{row.label}</td>
              <td className="px-3 py-2 tabular-nums text-primary-text">
                {formatNgn(row.walletsKobo, { forceDecimals: true })}
              </td>
              <td className="px-3 py-2 tabular-nums text-text-primary">
                {formatNgn(row.beneficiariesKobo, { forceDecimals: true })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
