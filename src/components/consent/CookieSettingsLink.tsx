"use client";

import { consentCopy } from "@/lib/consent/copy";
import { openCookieSettings } from "@/lib/consent";
import type { Locale } from "@/lib/i18n";

/** Footer link that reopens the consent panel (withdrawing consent must be as easy as giving it). */
export function CookieSettingsLink({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <button type="button" onClick={openCookieSettings} className={`cursor-pointer text-left ${className ?? ""}`}>
      {consentCopy[locale].footerLink}
    </button>
  );
}
