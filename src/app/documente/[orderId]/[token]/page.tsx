import { Suspense } from "react";
import { Check, Circle } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { fmtDate } from "@/lib/tms/format";
import { type OrderData } from "@/lib/tms/kinds";
import { getTmsStore } from "@/lib/tms/store";
import { verifyUploadToken } from "@/lib/tms/upload-link";
import { PositionPanel } from "./PositionPanel";
import { UploadForm } from "./UploadForm";
import { CARRIER_DOC_TYPES } from "./shared";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-10">
      <header className="mb-5 flex items-center justify-between">
        <Logo />
      </header>
      {children}
    </main>
  );
}

function Invalid() {
  return (
    <Shell>
      <section className="rounded-2xl border border-[#dde3ee] bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold">Link invalid sau expirat</h1>
        <p className="mt-1 text-sm text-[#5a6577]">Invalid or expired link</p>
      </section>
    </Shell>
  );
}

async function Content({ params }: { params: Promise<{ orderId: string; token: string }> }) {
  const { orderId, token } = await params;
  if (!verifyUploadToken(orderId, token)) return <Invalid />;
  let order = null;
  try {
    const store = await getTmsStore();
    order = store ? await store.get<OrderData>(orderId) : null;
  } catch {
    order = null;
  }
  if (!order || order.kind !== "order" || order.archived) return <Invalid />;

  const d = order.data;
  const first = d.stops.find((s) => s.kind === "load");
  const last = [...d.stops].reverse().find((s) => s.kind === "unload");
  const place = (s?: { city: string; country: string }) => (s ? `${s.city}${s.country ? ` (${s.country})` : ""}` : "—");
  const files = d.files ?? [];
  const received = (t: string) => files.filter((f) => f.docType === t).length;
  const firstMissing = CARRIER_DOC_TYPES.find((t) => t.value !== "other" && !received(t.value))?.value ?? "other";

  return (
    <Shell>
      <section className="rounded-2xl border border-[#dde3ee] bg-white p-5 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2a62b6]">Încarcă documente / Upload documents</p>
        <h1 className="mt-1 text-xl font-semibold">Comanda / Order {order.number ?? ""}</h1>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div className="col-span-2">
            <dt className="text-[#5a6577]">Rută / Route</dt>
            <dd className="font-medium">
              {place(first)} → {place(last)}
            </dd>
          </div>
          <div>
            <dt className="text-[#5a6577]">Încărcare / Loading</dt>
            <dd className="font-medium">{fmtDate(first?.date)}</dd>
          </div>
          <div>
            <dt className="text-[#5a6577]">Descărcare / Unloading</dt>
            <dd className="font-medium">{fmtDate(last?.date)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-[#5a6577]">Camion / Truck</dt>
            <dd className="font-medium">{d.vehicle.plate || "—"}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="chk" className="mt-4 rounded-2xl border border-[#dde3ee] bg-white p-5 shadow-sm">
        <h2 id="chk" className="text-base font-semibold">
          Documente / Documents
        </h2>
        <ul className="mt-3 divide-y divide-[#eef1f6]">
          {CARRIER_DOC_TYPES.map((t) => {
            const n = received(t.value);
            return (
              <li key={t.value} className="flex items-start gap-3 py-2.5 text-sm">
                {n ? <Check size={18} className="mt-0.5 shrink-0 text-green-700" aria-hidden /> : <Circle size={18} className="mt-0.5 shrink-0 text-[#b6bfce]" aria-hidden />}
                <span className="flex-1">
                  {t.ro}
                  <span className="block text-xs text-[#5a6577]">{t.en}</span>
                </span>
                <span className={n ? "font-medium text-green-800" : "text-[#5a6577]"}>{n ? `Primit / Received${n > 1 ? ` (${n})` : ""}` : t.value === "other" ? "Opțional" : "Lipsă / Missing"}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <PositionPanel orderId={orderId} token={token} lastAt={d.lastPosition?.source === "driver" ? d.lastPosition.at : undefined} />

      <section aria-labelledby="up" className="mt-4 rounded-2xl border border-[#dde3ee] bg-white p-5 shadow-sm">
        <h2 id="up" className="mb-4 text-base font-semibold">
          Încarcă / Upload
        </h2>
        <UploadForm orderId={orderId} token={token} defaultDocType={firstMissing} />
      </section>
      <p className="mt-6 text-center text-xs text-[#5a6577]">AXEL SAFE TRANSPORTING SRL</p>
    </Shell>
  );
}

export default function Page({ params }: { params: Promise<{ orderId: string; token: string }> }) {
  return (
    <Suspense fallback={<Shell><p className="text-sm text-[#5a6577]">Se încarcă… / Loading…</p></Shell>}>
      <Content params={params} />
    </Suspense>
  );
}
