import type { Metadata } from "next";
import { ReceiptText } from "lucide-react";
import { EmptyState, PageHeader, Panel } from "@/components/admin/kit";
import { ORDER_STATUS, type ClientData, type OrderData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { UnbilledPicker, type UnbilledGroup } from "./UnbilledPicker";

export const metadata: Metadata = { title: "Comenzi nefacturate" };

export default async function UnbilledPage() {
  const { store } = await tms();
  const [orders, clients] = await Promise.all([store.all<OrderData>("order"), store.all<ClientData>("client")]);
  const names = new Map(clients.map((c) => [c.id, c.data.name]));
  const open = orders
    .filter((o) => ["done", "unloaded", "docs_pending"].includes(o.status ?? "") && !o.data.invoiceIds?.length)
    .sort((a, b) => a.data.date.localeCompare(b.data.date));
  const map = new Map<string, UnbilledGroup>();
  for (const o of open) {
    const cid = o.data.clientId ?? "none";
    const g = map.get(cid) ?? { clientId: cid, clientName: names.get(cid) ?? "Fără client", orders: [] };
    g.orders.push({
      id: o.id,
      number: o.number ?? "—",
      date: o.data.date,
      route: `${o.data.route?.from ?? "—"} → ${o.data.route?.to ?? "—"}`,
      price: o.data.client.price,
      currency: o.data.client.currency,
      status: o.status ?? "",
      statusLabel: ORDER_STATUS[(o.status ?? "done") as keyof typeof ORDER_STATUS],
    });
    map.set(cid, g);
  }
  const groups = [...map.values()].sort((a, b) => a.clientName.localeCompare(b.clientName, "ro"));
  return (
    <>
      <PageHeader
        title="Comenzi nefacturate"
        subtitle="Comenzi finalizate, descărcate sau cu documente în așteptare, fără nicio factură către client."
        crumbs={[{ href: "/admin/comenzi", label: "Comenzi" }, { label: "Nefacturate" }]}
      />
      <Panel flush>
        {groups.length ? <UnbilledPicker groups={groups} /> : <EmptyState icon={ReceiptText} title="Totul este facturat" text="Nu există comenzi finalizate fără factură." />}
      </Panel>
    </>
  );
}
