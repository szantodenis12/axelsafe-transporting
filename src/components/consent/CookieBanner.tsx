"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { href } from "@/lib/routes";
import type { Locale } from "@/lib/i18n";
import { consentCopy } from "@/lib/consent/copy";
import { OPEN_SETTINGS_EVENT, parseConsent, readRawConsent, saveConsent, subscribeConsent } from "@/lib/consent";

const SERVER = "__server__";
const btn =
  "inline-flex h-11 min-w-[7.5rem] cursor-pointer items-center justify-center rounded-full border border-line-strong bg-surface px-5 text-[0.875rem] font-medium text-ink transition-colors duration-300 hover:border-[rgba(190,210,235,0.45)] hover:bg-surface-2 focus-visible:bg-surface-2";

function Toggle({ id, label, desc, checked, disabled, onChange, note }: { id: string; label: string; desc: string; checked: boolean; disabled?: boolean; onChange?: (v: boolean) => void; note?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-line py-3.5 first:border-t-0">
      <div className="min-w-0">
        <label htmlFor={id} className="text-[0.9375rem] font-medium text-ink">
          {label}
        </label>
        <p id={`${id}-d`} className="mt-1 text-[0.8125rem] leading-snug text-ink-2">
          {desc}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2.5 pt-0.5">
        {note && <span className="font-mono text-[0.6875rem] text-ink-3">{note}</span>}
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-describedby={`${id}-d`}
          onChange={(e) => onChange?.(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="pointer-events-none relative h-6 w-11 rounded-full border border-line-strong bg-bg transition-colors peer-checked:border-accent peer-checked:bg-accent/30 peer-disabled:opacity-60 peer-focus-visible:outline peer-focus-visible:outline-[1.5px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-ink-2 after:transition-transform peer-checked:after:translate-x-5 peer-checked:after:bg-accent"
        />
      </div>
    </div>
  );
}

/** Consent banner + settings panel. Non-blocking (no backdrop). Shown when there is no valid stored choice, or when reopened from the footer. */
export function CookieBanner({ locale }: { locale: Locale }) {
  const c = consentCopy[locale];
  const uid = useId();
  const stored = useSyncExternalStore(subscribeConsent, readRawConsent, () => SERVER);
  const [reopened, setReopened] = useState(false);
  const [view, setView] = useState<"main" | "settings">("main");
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const moveFocus = useRef(false);

  const visible = stored !== SERVER && (stored === "" || reopened);

  // footer "Cookie settings" → open the settings view prefilled with the current choice
  useEffect(() => {
    const onOpen = () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const cur = parseConsent(readRawConsent());
      setAnalytics(cur?.analytics ?? false);
      setMarketing(cur?.marketing ?? false);
      setView("settings");
      moveFocus.current = true;
      setReopened(true);
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, onOpen);
  }, []);

  // focus moves into the panel only when the user asked for it (footer link, "Settings"); a first-visit banner does not steal focus
  useEffect(() => {
    if (visible && moveFocus.current) {
      moveFocus.current = false;
      panel.current?.focus();
    }
  }, [visible, view]);

  const close = useCallback(() => {
    setReopened(false);
    setView("main");
    const el = opener.current;
    opener.current = null;
    if (el?.isConnected) requestAnimationFrame(() => el.focus());
  }, []);

  const choose = (a: boolean, m: boolean) => {
    saveConsent({ analytics: a, marketing: m });
    close();
  };

  if (!visible) return null;

  const policyHref = href(locale, "cookies");
  const settings = view === "settings";

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="false"
      aria-label={c.region}
      aria-labelledby={`${uid}-t`}
      aria-describedby={`${uid}-d`}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        if (settings) {
          setView("main");
          moveFocus.current = true;
        } else if (reopened) close();
      }}
      className="fixed inset-x-0 bottom-0 z-[90] px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(0.75rem,env(safe-area-inset-bottom))] outline-none sm:inset-x-auto sm:bottom-6 sm:left-6 sm:max-w-[34rem] sm:p-0"
    >
      <div className="max-h-[calc(100svh-1.5rem)] overflow-y-auto rounded-2xl border border-line-strong bg-bg-2 p-5 shadow-[0_18px_60px_rgba(0,0,0,0.55)] md:p-6">
        <p id={`${uid}-t`} className="t-label !text-ink">
          {settings ? c.settingsTitle : c.title}
        </p>
        <p id={`${uid}-d`} className="mt-2.5 text-[0.875rem] leading-relaxed text-ink-2">
          {settings ? c.settingsText : c.text}{" "}
          <Link href={policyHref} className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-accent">
            {c.policy}
          </Link>
        </p>

        {settings && (
          <div className="mt-4">
            <Toggle id={`${uid}-n`} label={c.categories.necessary[0]} desc={c.categories.necessary[1]} checked disabled note={c.alwaysOn} />
            <Toggle id={`${uid}-a`} label={c.categories.analytics[0]} desc={c.categories.analytics[1]} checked={analytics} onChange={setAnalytics} />
            <Toggle id={`${uid}-m`} label={c.categories.marketing[0]} desc={c.categories.marketing[1]} checked={marketing} onChange={setMarketing} />
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2.5">
          {settings ? (
            <>
              <button type="button" className={btn} onClick={() => choose(false, false)}>
                {c.rejectAll}
              </button>
              <button type="button" className={btn} onClick={() => choose(analytics, marketing)}>
                {c.save}
              </button>
              <button type="button" className={btn} onClick={() => choose(true, true)}>
                {c.acceptAll}
              </button>
            </>
          ) : (
            <>
              <button type="button" className={btn} onClick={() => choose(true, true)}>
                {c.acceptAll}
              </button>
              <button type="button" className={btn} onClick={() => choose(false, false)}>
                {c.rejectAll}
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => {
                  const cur = parseConsent(readRawConsent());
                  setAnalytics(cur?.analytics ?? false);
                  setMarketing(cur?.marketing ?? false);
                  moveFocus.current = true;
                  setView("settings");
                }}
              >
                {c.settings}
              </button>
            </>
          )}
        </div>
        {settings && !reopened && (
          <button type="button" onClick={() => setView("main")} className="mt-3 cursor-pointer text-[0.8125rem] text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
            {c.back}
          </button>
        )}
        {settings && reopened && (
          <button type="button" onClick={close} className="mt-3 cursor-pointer text-[0.8125rem] text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
            {c.back}
          </button>
        )}
      </div>
    </div>
  );
}
