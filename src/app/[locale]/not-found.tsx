"use client";

import { usePathname } from "next/navigation";
import { Pill } from "@/components/ui/Pill";
import { defaultLocale, hasLocale } from "@/lib/i18n";
import { href } from "@/lib/routes";

const texts = {
  en: {
    title: "This page could not be found.",
    text: "The address may have changed or the link may no longer be valid.",
    home: "Back to home",
    contact: "Contact us",
  },
  es: {
    title: "No hemos encontrado esta página.",
    text: "Es posible que la dirección haya cambiado o que el enlace ya no sea válido.",
    home: "Volver al inicio",
    contact: "Contacta con nosotros",
  },
  ro: {
    title: "Pagina nu a fost găsită.",
    text: "Este posibil ca adresa să se fi schimbat sau ca linkul să nu mai fie valabil.",
    home: "Înapoi la pagina principală",
    contact: "Contactează-ne",
  },
} as const;

/** Rendered when notFound() is thrown inside the locale segment. No params are available here, so the locale is read from the URL. */
export default function NotFound() {
  const first = (usePathname() ?? "").split("/")[1] ?? "";
  const locale = hasLocale(first) ? first : defaultLocale;
  const t = texts[locale];
  return (
    <section className="relative isolate overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[50%] bg-[radial-gradient(70%_90%_at_50%_100%,rgba(183,212,247,0.12),rgba(183,212,247,0.03)_45%,transparent_72%)]"
      />
      <div className="wrap flex min-h-[88svh] flex-col justify-end pb-[clamp(56px,9vh,120px)] pt-[calc(var(--header-h)+56px)]">
        <h1 className="t-h1 max-w-[16ch]">
          <span className="mask-line">
            <span style={{ "--d": "0.18s" } as React.CSSProperties}>{t.title}</span>
          </span>
        </h1>
        <p className="t-lead fade-up mt-7 max-w-[44ch]" style={{ "--d": "0.45s" } as React.CSSProperties}>
          {t.text}
        </p>
        <div className="fade-up mt-9 flex flex-wrap gap-3" style={{ "--d": "0.6s" } as React.CSSProperties}>
          <Pill href={href(locale, "home")}>{t.home}</Pill>
          <Pill href={href(locale, "contact")} variant="ghost" arrow="diag">
            {t.contact}
          </Pill>
        </div>
      </div>
    </section>
  );
}
