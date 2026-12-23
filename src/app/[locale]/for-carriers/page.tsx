import { factL } from "@/content/facts";
import { altFor } from "@/content/copy/alts";
import { FaqSection } from "@/components/sections/FaqSection";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHero } from "@/components/pages/PageHero";
import { SectionHead } from "@/components/pages/SectionHead";
import { HairlineList } from "@/components/pages/HairlineList";
import { breadcrumbJsonLd } from "@/components/pages/breadcrumbs";
import { CarrierForm } from "@/components/forms/CarrierForm";
import { Reveal } from "@/components/ui/Reveal";
import { Ph } from "@/components/ui/Ph";
import { ArrowLink } from "@/components/ui/Pill";
import { fact } from "@/content/companyData";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { anchors, href } from "@/lib/routes";
import { JsonLd, pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/for-carriers">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  return pageMetadata(locale, "forCarriers", getDictionary(locale).meta.forCarriers);
}

export default async function ForCarriersPage({ params }: PageProps<"/[locale]/for-carriers">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const t = dict.forCarriers;
  const verification = factL("carrierVerification", locale);
  const carrierEmail = fact("carrierEmail");
  const benefits = factL("carrierBenefits", locale);
  const offer = factL("carrierOffer", locale);

  return (
    <>
      <JsonLd data={breadcrumbJsonLd(locale, [{ key: "forCarriers", name: dict.nav.items[4].label }])} />

      <PageHero
        eyebrow={t.hero.eyebrow}
        pageName={dict.footer.exploreItems[4].label}
        titleLines={t.hero.titleLines}
        paragraphs={t.hero.paragraphs}
        primary={{ href: href(locale, "forCarriers", anchors.carrierForm), label: t.hero.cta }}
        image={{
          src: "/media/trailer-detail.jpg",
          alt: altFor(locale, "Rain-soaked curtainsider trailer with tensioned straps, lit by the lamps of a depot at night."),
          position: "object-[62%_center]",
        }}
      />

      {/* 01 — Working together */}
      <section className="section-y">
        <div className="wrap grid-12 gap-y-10">
          <SectionHead eyebrow={t.intro.eyebrow} title={t.intro.title} className="col-span-12 lg:col-span-8" titleClassName="t-h2 max-w-[16ch]" />
          <Reveal delay={120} data-speed="0.03" className="col-span-12 md:col-span-8 md:col-start-5 lg:col-span-5 lg:col-start-7">
            <div className="space-y-5">
              {t.intro.paragraphs.map((p, i) => (
                <p key={p} className={i === 0 ? "text-[1.1875rem] leading-snug tracking-[-0.012em] text-ink" : "t-body"}>
                  {p}
                </p>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 02 — Four steps as full-width numbered rows */}
      <section className="section-y band-soft">
        <div className="wrap">
          <SectionHead eyebrow={t.process.eyebrow} title={t.process.title} titleClassName="t-h2 max-w-[15ch]" />
          <ol className="m-block mt-14 border-t border-line md:mt-12">
            {t.process.steps.map((s, i) => (
              <Reveal as="li" key={s.title} delay={i * 80} className="grid-12 items-baseline gap-y-3 border-b border-line py-8 max-md:gap-y-2 max-md:py-5 md:py-10">
                <span
                  aria-hidden
                  className="col-span-12 text-[clamp(2rem,3.4vw,3rem)] leading-none font-light tracking-[-0.04em] text-ink-3/70 tabular-nums md:col-span-2"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="t-h3 col-span-12 md:col-span-4">{s.title}</h3>
                <p className="t-body col-span-12 max-w-[44ch] md:col-span-6 md:col-start-7">{s.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* 03 — What we ask for [PLACEHOLDER data] */}
      <section className="section-y">
        <div className="wrap grid-12 gap-y-10">
          <div className="col-span-12 lg:col-span-5">
            <SectionHead eyebrow={t.extras.requirementsEyebrow} title={t.extras.requirementsTitle} titleClassName="t-h2 max-w-[11ch]" />
          </div>
          <Reveal delay={120} data-speed="0.04" className="col-span-12 lg:col-span-6 lg:col-start-7">
            <Ph k="carrierVerification">
              <HairlineList items={verification} rowClassName="py-5" />
            </Ph>
            <ArrowLink href={href(locale, "vetting")} className="mt-8">
              {t.extras.requirementsLink}
            </ArrowLink>
          </Reveal>
        </div>
      </section>

      {/* 05 — What you get: carrier benefits + the carrier offer (all verified in companyData) */}
      <section className="section-y band-soft">
        <div className="wrap grid-12 gap-y-10">
          <div className="col-span-12 lg:col-span-5">
            <SectionHead eyebrow={t.extras.benefitsEyebrow} title={t.extras.benefitsTitle} titleClassName="t-h2 max-w-[11ch]" />
          </div>
          <Reveal delay={120} data-speed="0.04" className="col-span-12 lg:col-span-6 lg:col-start-7">
            <ul className="border-t border-line">
              {[
                ...benefits.map((b) => ({ ...b, ph: false })),
                ...offer.map((b) => ({ ...b, ph: true })),
              ].map((b, i) => {
                const row = (
                  <>
                    <span className="t-label w-6 shrink-0 !text-ink-3">{String(i + 1).padStart(2, "0")}</span>
                    <span>
                      <span className="t-body block !text-ink">{b.title}</span>
                      <span className="t-small mt-1.5 block">{b.text}</span>
                    </span>
                  </>
                );
                return b.ph ? (
                  <Ph key={b.title} k="carrierOffer" as="li" className="flex items-baseline gap-5 border-b border-line py-5">
                    {row}
                  </Ph>
                ) : (
                  <li key={b.title} className="flex items-baseline gap-5 border-b border-line py-5">
                    {row}
                  </li>
                );
              })}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* Enquiry */}
      <FaqSection
        id="carrier-faq"
        title={dict.faq.title}
        items={dict.faq.carriers}
        cta={{ href: href(locale, "forCarriers", anchors.carrierForm), label: t.hero.cta }}
      />

      <section id={anchors.carrierForm} className="section-y band-soft scroll-mt-[var(--header-h)]">
        <div className="wrap grid-12 gap-y-12">
          <div className="col-span-12 lg:col-span-4">
            <Reveal className="lg:sticky lg:top-[calc(var(--header-h)+48px)]">
              <h2 className="t-h2 max-w-[12ch]">{t.enquiry.title}</h2>
              <p className="t-lead mt-7 max-w-[32ch]">{t.enquiry.text}</p>
              <p className="t-small mt-8 border-t border-line pt-6 max-w-[34ch]">
                <Ph k="carrierEmail">
                  <a href={`mailto:${carrierEmail}`} className="break-words text-ink transition-colors hover:text-accent max-md:inline-flex max-md:min-h-[44px] max-md:items-center">
                    {carrierEmail}
                  </a>
                </Ph>
              </p>
            </Reveal>
          </div>
          <Reveal variant="fade" delay={120} className="col-span-12 lg:col-span-7 lg:col-start-6">
            <div className="rounded-[22px] border border-line bg-surface/40 p-6 md:p-10">
              <CarrierForm />
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
