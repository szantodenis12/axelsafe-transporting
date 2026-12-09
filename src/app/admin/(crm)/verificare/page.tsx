import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { Badge, DescList, Notice, PageHeader, Panel, SelectOptions } from "@/components/admin/kit";
import { COUNTRIES, type PartnerBase } from "@/lib/tms/kinds";
import { fmtDateTime } from "@/lib/tms/format";
import { tms } from "@/lib/tms/store";
import { fetchCompany } from "../parteneri/_shared/company-lookup";
import { PARTNER_LABEL, PARTNER_ROUTE, vatKey, type PartnerKind } from "../parteneri/_shared/partner-io";

export const metadata: Metadata = { title: "Verificare ANAF / VIES" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const KINDS: PartnerKind[] = ["client", "carrier", "vendor"];

export default async function VerificarePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { store } = await tms();
  const sp = await searchParams;
  const vat = one(sp.vat).trim().slice(0, 30);
  const country = one(sp.country) || "RO";
  const result = vat ? await fetchCompany(vat, country) : null;

  const existing: { kind: PartnerKind; id: string; name: string }[] = [];
  if (result?.ok) {
    const k = vatKey(result.company.vatNumber);
    const lists = await Promise.all(KINDS.map((kind) => store.all<PartnerBase>(kind)));
    lists.forEach((list, i) => {
      for (const r of list) if (vatKey(r.data.vatNumber) === k) existing.push({ kind: KINDS[i], id: r.id, name: r.data.name });
    });
  }

  const c = result?.ok ? result.company : null;
  const prefill = c
    ? new URLSearchParams(
        Object.entries({ vat: c.vatNumber, name: c.name, address: c.address, city: c.city, county: c.county, country: c.country, reg: c.regNumber, vatPayer: c.vatPayer ? "1" : "" }).filter((e): e is [string, string] => Boolean(e[1])),
      ).toString()
    : "";

  return (
    <>
      <PageHeader title="Verificare ANAF / VIES" subtitle="Verifici o firmă după CUI (ANAF) sau după codul de TVA european (VIES) înainte să lucrezi cu ea." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Parteneri" }, { label: "Verificare ANAF / VIES" }]} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <Panel title="Caută firma">
          <form method="get" action="/admin/verificare" className="space-y-4">
            <div>
              <label htmlFor="country" className="a-field-label">Țară</label>
              <select id="country" name="country" defaultValue={country} className="a-select">
                <SelectOptions options={Object.entries(COUNTRIES).map(([k, v]) => [k, `${v} (${k})`] as [string, string])} />
              </select>
            </div>
            <div>
              <label htmlFor="vat" className="a-field-label">CUI / cod TVA</label>
              <input id="vat" name="vat" defaultValue={vat} className="a-input" placeholder="RO12345678 sau DE123456789" autoComplete="off" required />
              <p className="a-field-hint">Pentru România poți scrie doar cifrele. Pentru alte țări UE, cu sau fără prefix.</p>
            </div>
            <button type="submit" className="a-btn a-btn-primary">
              <Search size={15} /> Verifică
            </button>
          </form>
        </Panel>

        <div className="space-y-4">
          {result && !result.ok ? <Notice tone="red" title="Verificarea nu a reușit">{result.error}</Notice> : null}
          {c ? (
            <Panel
              title={c.name ?? "Firmă găsită"}
              subtitle={`Sursă: ${c.source === "anaf" ? "ANAF" : "VIES"} · ${fmtDateTime(c.checkedAt)}`}
              actions={c.inactive || c.valid === false ? <Badge tone="red">{c.source === "vies" ? "Cod TVA invalid" : "Inactivă fiscal"}</Badge> : <Badge tone="green">{c.source === "vies" ? "Cod TVA valid" : "Activă"}</Badge>}
            >
              <div className="space-y-5">
                {c.note ? <Notice tone={c.inactive ? "red" : "amber"}>{c.note}</Notice> : null}
                <DescList
                  items={[
                    { label: "Denumire", value: c.name },
                    { label: "CUI / cod TVA", value: c.vatNumber },
                    { label: "Țară", value: COUNTRIES[c.country] ?? c.country },
                    { label: "Plătitor TVA", value: c.vatPayer === undefined ? undefined : c.vatPayer ? "Da" : "Nu" },
                    { label: "Nr. Reg. Com.", value: c.regNumber },
                    { label: "Cod CAEN", value: c.caen },
                    { label: "Stare înregistrare", value: c.status },
                    { label: "Adresă", value: c.address, wide: true },
                  ]}
                />
                <div className="border-t border-line pt-4">
                  {existing.length ? (
                    <div className="space-y-2">
                      <p className="text-[0.875rem] font-medium text-ink">Există deja în platformă</p>
                      {existing.map((e) => (
                        <Link key={e.id} href={`${PARTNER_ROUTE[e.kind]}/${e.id}`} className="a-btn mr-2">
                          {PARTNER_LABEL[e.kind]}: {e.name} <ArrowRight size={14} />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/admin/clienti/noua?${prefill}`} className="a-btn a-btn-primary">
                        Adaugă ca client
                      </Link>
                      <Link href={`/admin/transportatori/noua?${prefill}`} className="a-btn">
                        Adaugă ca transportator
                      </Link>
                      <Link href={`/admin/furnizori/noua?${prefill}`} className="a-btn a-btn-ghost">
                        Adaugă ca furnizor
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </Panel>
          ) : null}
          {!result ? <Notice tone="blue">Introdu un CUI sau un cod de TVA și apasă „Verifică”. Datele vin direct de la ANAF (România) sau din VIES (restul UE).</Notice> : null}
        </div>
      </div>
    </>
  );
}
