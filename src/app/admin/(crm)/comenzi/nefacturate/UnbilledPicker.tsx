"use client";

import Link from "next/link";
import { useState } from "react";
import { ReceiptText } from "lucide-react";
import { Badge } from "@/components/admin/kit";
import { fmtDate, fmtMoney } from "@/lib/tms/format";

export type UnbilledGroup = {
  clientId: string;
  clientName: string;
  orders: { id: string; number: string; date: string; unloadDate?: string; route: string; price?: number; currency: string; status: string; statusLabel: string }[];
};

/** Orders grouped by client with checkboxes; "Facturează selecția" links to the invoice form. */
export function UnbilledPicker({ groups }: { groups: UnbilledGroup[] }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (ids: string[], on: boolean) =>
    setSel((s) => {
      const n = new Set(s);
      for (const id of ids) {
        if (on) n.add(id);
        else n.delete(id);
      }
      return n;
    });
  // an invoice goes to ONE client: orders of several clients are not combined
  const selectedClients = groups.filter((g) => g.orders.some((o) => sel.has(o.id)));
  const href = `/admin/facturi/noua?${[...sel].map((id) => `orderId=${encodeURIComponent(id)}`).join("&")}`;
  const mixed = selectedClients.length > 1;
  return (
    <div>
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-[var(--a-panel-solid)] px-5 py-3">
        <p className="text-[0.875rem] text-ink-2">
          {sel.size ? `${sel.size} comenzi selectate` : "Bifează comenzile de facturat (un client per factură)."}
          {mixed ? <span className="ml-2" style={{ color: "var(--tone-red-fg)" }}>Alege comenzi de la un singur client.</span> : null}
        </p>
        {sel.size && !mixed ? (
          <Link href={href} className="a-btn a-btn-primary a-btn-sm">
            <ReceiptText size={14} /> Facturează selecția
          </Link>
        ) : (
          <span className="a-btn a-btn-primary a-btn-sm opacity-50" aria-disabled>
            <ReceiptText size={14} /> Facturează selecția
          </span>
        )}
      </div>
      {groups.map((g) => {
        const ids = g.orders.map((o) => o.id);
        const all = ids.every((id) => sel.has(id));
        return (
          <section key={g.clientId} className="border-b border-line last:border-0">
            <div className="flex items-center gap-3 bg-[var(--tone-grey-bg)] px-5 py-2.5">
              <input type="checkbox" className="a-check" checked={all} onChange={(e) => toggle(ids, e.target.checked)} aria-label={`Selectează toate comenzile ${g.clientName}`} />
              <Link href={`/admin/clienti/${g.clientId}`} className="row-link font-medium">
                {g.clientName}
              </Link>
              <span className="text-[0.8125rem] text-ink-3">{g.orders.length} comenzi</span>
            </div>
            <div className="a-table-wrap">
              <table className="a-table">
                <tbody>
                  {g.orders.map((o) => (
                    <tr key={o.id}>
                      <td style={{ width: 36 }}>
                        <input type="checkbox" className="a-check" checked={sel.has(o.id)} onChange={(e) => toggle([o.id], e.target.checked)} aria-label={`Selectează ${o.number}`} />
                      </td>
                      <td>
                        <Link href={`/admin/comenzi/${o.id}`} className="row-link whitespace-nowrap">
                          {o.number}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap">{fmtDate(o.date)}</td>
                      <td className="whitespace-nowrap">{o.route}</td>
                      <td className="max-md:hidden">
                        <Badge tone="teal">{o.statusLabel}</Badge>
                      </td>
                      <td className="num whitespace-nowrap">{fmtMoney(o.price, o.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
