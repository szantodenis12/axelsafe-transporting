import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Check, ShieldCheck, X } from "lucide-react";
import { ClaudeLogo } from "@/components/admin/ClaudeLogo";
import { Logo } from "@/components/ui/Logo";
import { getCurrentUser } from "@/lib/admin/auth";
import { validateAuthRequest } from "@/lib/mcp/oauth";
import { decideConsent } from "./actions";

export const metadata: Metadata = { title: "Conectare cu Claude" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const ROLE_LABEL: Record<string, string> = { admin: "administrator", dispatcher: "dispecer", accounting: "contabilitate" };
const FIELDS = ["client_id", "redirect_uri", "response_type", "state", "code_challenge", "code_challenge_method", "scope", "resource"] as const;

export default function ConsentPage({ searchParams }: { searchParams: SP }) {
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-12">
      <div className="flex w-full max-w-[460px] flex-col gap-8">
        <Logo size="lg" />
        <Suspense fallback={<div aria-hidden className="h-[320px] animate-pulse rounded-[18px] border border-line bg-bg-2/60" />}>
          <Consent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Consent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const get = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? null;
  };
  const user = await getCurrentUser();
  if (!user) {
    const qs = new URLSearchParams(FIELDS.flatMap((k) => (get(k) ? [[k, get(k)!] as [string, string]] : [])));
    redirect(`/admin/login?next=${encodeURIComponent(`/admin/oauth/consent?${qs}`)}`);
  }
  const result = await validateAuthRequest(get);
  if (!result.ok) {
    return (
      <section className="a-panel p-6">
        <h1 className="a-title">Cerere invalidă</h1>
        <p className="mt-3 text-[0.9375rem] text-ink-2">{result.description}</p>
        <Link href="/admin" className="a-btn mt-5 inline-flex">Înapoi la platformă</Link>
      </section>
    );
  }
  const { req } = result;
  const host = new URL(req.redirectUri).host;
  const readOnlyHint = user.role === "accounting" ? "Ca utilizator de contabilitate, Claude va avea acces doar la partea financiară (facturi, încasări, curs valutar)." : "Claude va avea aceleași drepturi ca ale tale în platformă.";

  return (
    <section className="a-panel flex flex-col gap-5 p-6">
      <div className="flex items-center gap-3">
        <ClaudeLogo size={36} />
        <div>
          <p className="t-label eyebrow">Conectare cu Claude</p>
          <h1 className="a-title !text-[1.375rem]">Permiți accesul?</h1>
        </div>
      </div>
      <p className="text-[0.9375rem] text-ink-2">
        <strong className="text-ink">{req.client.name}</strong> solicită acces la platforma <strong className="text-ink">AXEL SAFE</strong> ca{" "}
        <strong className="text-ink">{user.name}</strong>, rol <strong className="text-ink">{ROLE_LABEL[user.role] ?? user.role}</strong>.
      </p>
      <ul className="flex flex-col gap-2 text-[0.875rem] text-ink-2">
        <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0" aria-hidden /> Poate citi comenzi, facturi, flotă, parteneri și rapoarte.</li>
        <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0" aria-hidden /> Poate crea task-uri, note, cotații și schimba statusul comenzilor.</li>
        <li className="flex gap-2"><ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden /> {readOnlyHint} Înregistrările finalizate rămân blocate, iar toate acțiunile apar în istoric ca „{user.name} (via Claude)”.</li>
      </ul>
      <p className="text-[0.8125rem] text-ink-3">
        După aprobare ești redirecționat către <span className="font-mono">{host}</span>. Poți revoca accesul oricând din Setări › Integrări.
      </p>
      <form action={decideConsent} className="flex flex-wrap gap-3">
        {FIELDS.map((k) => (get(k) ? <input key={k} type="hidden" name={k} value={get(k)!} /> : null))}
        <button type="submit" name="decision" value="allow" className="a-btn a-btn-primary">
          <Check size={15} aria-hidden /> Permite
        </button>
        <button type="submit" name="decision" value="deny" className="a-btn">
          <X size={15} aria-hidden /> Refuză
        </button>
      </form>
    </section>
  );
}
