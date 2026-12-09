import { fmtDate, fmtMoney } from "@/lib/tms/format";
import { COUNTRIES, type Cargo, type OrderData, type Stop } from "@/lib/tms/kinds";

export const stopAddress = (s: Stop) => [s.address, [s.postalCode, s.city].filter(Boolean).join(" "), s.country ? COUNTRIES[s.country] ?? s.country : ""].filter(Boolean).join(", ");

export const stopWhen = (s: Stop) => {
  const a = [s.date ? fmtDate(s.date) : "", s.time ?? ""].filter(Boolean).join(" ");
  const b = [s.dateTo && s.dateTo !== s.date ? fmtDate(s.dateTo) : "", s.timeTo ?? ""].filter(Boolean).join(" ");
  return b ? `${a} – ${b}` : a;
};

export const cargoLine = (c: Cargo) =>
  [c.load, c.type, c.quantity ? `${c.quantity} ${c.packaging ?? "buc."}` : c.packaging, c.weightKg ? `${c.weightKg} kg` : "", c.volumeM3 ? `${c.volumeM3} m³` : "", c.ldm ? `${c.ldm} LDM` : "", c.adrClass && c.adrClass !== "Fără" ? `ADR ${c.adrClass}` : "", c.description]
    .filter(Boolean)
    .join(" · ");

/** Prefilled Romanian message for the carrier (WhatsApp). */
export function orderWaText(number: string | undefined, o: OrderData): string {
  const lines: string[] = [`Bună ziua,`, `Comandă de transport ${number ?? ""}${o.clientRef ? ` (ref. ${o.clientRef})` : ""}`, `Rută: ${o.route?.from ?? "—"} → ${o.route?.to ?? "—"}`];
  for (const s of o.stops) {
    lines.push("", `${s.kind === "load" ? "Încărcare" : "Descărcare"}: ${stopWhen(s)}`.trim());
    lines.push([s.company, stopAddress(s)].filter(Boolean).join(", "));
    if (s.reference) lines.push(`Referință: ${s.reference}`);
    if (s.contact) lines.push(`Contact: ${s.contact}`);
  }
  if (o.cargo.length) lines.push("", `Marfă: ${o.cargo.map(cargoLine).join(" | ")}`);
  if (o.carrier.price != null) lines.push(`Preț agreat: ${fmtMoney(o.carrier.price, o.carrier.currency)}`);
  lines.push("", "Vă rugăm să confirmați comanda și să ne transmiteți numărul de înmatriculare și datele șoferului. Mulțumim!");
  return lines.join("\n");
}
