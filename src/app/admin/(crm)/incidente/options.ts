import type { CarrierData, ClientData, DriverData, OrderData } from "@/lib/tms/kinds";
import type { TmsStore } from "@/lib/tms/types";
import type { PartnerOptions } from "./PartnerPicker";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "ro");

export async function incidentOptions(store: TmsStore): Promise<{ partners: PartnerOptions; orders: { id: string; label: string }[] }> {
  const [clients, carriers, drivers, orders] = await Promise.all([
    store.all<ClientData>("client"),
    store.all<CarrierData>("carrier"),
    store.all<DriverData>("driver"),
    store.list<OrderData>("order", { limit: 200, order: "created_desc" }),
  ]);
  return {
    partners: {
      client: clients.map((c) => ({ id: c.id, name: c.data.name })).sort(byName),
      carrier: carriers.map((c) => ({ id: c.id, name: c.data.name })).sort(byName),
      driver: drivers.map((c) => ({ id: c.id, name: c.data.name })).sort(byName),
    },
    orders: orders.rows.map((o) => ({ id: o.id, label: [o.number, o.title].filter(Boolean).join(" · ") || o.id.slice(0, 8) })),
  };
}
