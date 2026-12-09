"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

export const THEME_KEY = "axel_admin_theme";
type Theme = "light" | "dark";

const read = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
const subscribe = (cb: () => void) => {
  window.addEventListener("axel-theme", cb);
  return () => window.removeEventListener("axel-theme", cb);
};

function apply(theme: Theme) {
  const el = document.documentElement;
  el.setAttribute("data-switching", "");
  el.dataset.theme = theme;
  el.style.colorScheme = theme;
  window.setTimeout(() => el.removeAttribute("data-switching"), 250);
  window.dispatchEvent(new Event("axel-theme"));
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => "dark" as Theme);
  const set = (next: Theme) => {
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
    apply(next);
  };
  return { theme, set, toggle: () => set(theme === "dark" ? "light" : "dark") };
}

/** Sidebar row: label + switch. */
export function ThemeSwitchRow() {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <div className="flex items-center gap-3 px-2.5 py-2 text-[0.8125rem] text-[var(--side-ink-2)]">
      <Moon size={15} strokeWidth={1.7} aria-hidden className="text-[var(--side-ink-3)]" />
      <span className="flex-1">Mod întunecat</span>
      <button type="button" role="switch" aria-checked={dark} aria-label="Mod întunecat" className="a-switch" onClick={toggle} />
    </div>
  );
}

/** Top bar icon button. */
export function ThemeIconButton() {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <button type="button" onClick={toggle} className="a-btn a-btn-ghost a-btn-icon" title={dark ? "Mod luminos" : "Mod întunecat"} aria-label={dark ? "Treci pe modul luminos" : "Treci pe modul întunecat"}>
      {dark ? <Sun size={17} strokeWidth={1.7} /> : <Moon size={17} strokeWidth={1.7} />}
    </button>
  );
}
