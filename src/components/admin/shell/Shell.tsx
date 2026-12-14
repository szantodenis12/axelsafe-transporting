"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Bell, ChevronDown, LogOut, Menu, Plus, Search, X } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { logoutAction } from "@/app/admin/login/actions";
import { canAccess } from "@/lib/admin/access";
import type { UserRole } from "@/lib/leads/schema";
import { isActive, isItemActive, navFor, titleFor, type NavItem } from "./nav";
import { ThemeIconButton, ThemeSwitchRow } from "./ThemeToggle";

export type ShellCounts = Partial<Record<string, number>>;
export type ShellUser = { name: string; role: string; initials: string; roleKey?: UserRole };

function CountBadge({ value }: { value?: number }) {
  return typeof value === "number" && value > 0 ? <span className="a-side-count">{value > 99 ? "99+" : value}</span> : null;
}

/**
 * One category (Daiamar pattern): a row with icon + chevron; its pages slide open underneath on a guide line.
 * Open by default while one of its pages is active; a click toggles it (remembered per route).
 */
function SideItem({ item, pathname, counts, onNavigate }: { item: NavItem; pathname: string; counts?: ShellCounts; onNavigate?: () => void }) {
  const active = isItemActive(pathname, item);
  const [toggled, setToggled] = useState<{ path: string; open: boolean } | null>(null);
  const open = toggled && toggled.path === pathname ? toggled.open : active;
  const Icon = item.icon;
  const id = `nav-${item.key}`;

  if (!item.children) {
    return (
      <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined} className="a-side-link">
        <Icon size={17} strokeWidth={1.7} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <CountBadge value={item.count ? counts?.[item.count] : undefined} />
      </Link>
    );
  }
  // the most specific active child (e.g. /comenzi/nefacturate beats /comenzi)
  const current = item.children.filter((c) => isActive(pathname, c)).sort((x, y) => y.href.length - x.href.length)[0];
  return (
    <div>
      <button
        type="button"
        className="a-side-link"
        data-group-active={active || undefined}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setToggled({ path: pathname, open: !open })}
      >
        <Icon size={17} strokeWidth={1.7} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {!open ? <CountBadge value={item.count ? counts?.[item.count] : undefined} /> : null}
        <ChevronDown size={15} strokeWidth={1.8} aria-hidden className="a-side-chev" data-open={open || undefined} />
      </button>
      <div className="a-side-subwrap" data-open={open || undefined} id={id}>
        <div className="a-side-subclip">
          <div className="a-side-subnav">
            {item.children.map((c) => (
              <Link key={c.href} href={c.href} onClick={onNavigate} tabIndex={open ? undefined : -1} aria-current={c === current ? "page" : undefined} className="a-side-sub">
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                <CountBadge value={c.count ? counts?.[c.count] : undefined} />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SideNav({ pathname, counts, onNavigate, role }: { pathname: string; counts?: ShellCounts; onNavigate?: () => void; role?: UserRole }) {
  // loading frame (no session read yet): neutral placeholders, never the full menu
  if (!pathname) {
    return (
      <div aria-hidden className="flex flex-col gap-2 px-4 pt-6">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className="h-7 rounded-lg bg-[var(--side-hover)]" style={{ width: `${55 + ((i * 37) % 40)}%` }} />
        ))}
      </div>
    );
  }
  return (
    <nav aria-label="Meniu principal" className="flex flex-col gap-1 pb-4">
      {navFor(role).map((g) => (
        <div key={g.label}>
          <p className="a-side-group">{g.label}</p>
          <div className="flex flex-col gap-px px-2.5">
            {g.items.map((item) => (
              <SideItem key={item.key} item={item} pathname={pathname} counts={counts} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

function UserFoot({ user }: { user?: ShellUser }) {
  return (
    <div className="border-t border-[var(--side-line)] px-3 py-3">
      <ThemeSwitchRow />
      <div className="mt-1 flex items-center gap-2.5 px-1">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--side-active)] font-mono text-[0.6875rem] text-[var(--side-ink)]">
          {user?.initials ?? "·"}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[0.8125rem] font-medium text-[var(--side-ink)]">{user?.name ?? "…"}</p>
          <p className="truncate text-[0.75rem] text-[var(--side-ink-3)]">{user?.role ?? ""}</p>
        </div>
        <form action={logoutAction}>
          <button type="submit" title="Deconectare" className="grid h-8 w-8 place-items-center rounded-full text-[var(--side-ink-2)] hover:bg-[var(--side-hover)] hover:text-[var(--side-ink)]">
            <LogOut size={15} strokeWidth={1.8} aria-hidden />
            <span className="sr-only">Deconectare</span>
          </button>
        </form>
      </div>
    </div>
  );
}

function GlobalSearch({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      className={`relative ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) router.push(`/admin/cautare?q=${encodeURIComponent(q.trim())}`);
      }}
    >
      <Search size={15} strokeWidth={1.8} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        type="search"
        placeholder="Caută comenzi, facturi, clienți, nr. auto…"
        aria-label="Căutare globală"
        className="a-input a-input-sm !pl-9"
      />
    </form>
  );
}

type ShellProps = { counts?: ShellCounts; user?: ShellUser; demo?: boolean; children: ReactNode };

/** App frame bound to the current URL. Render inside <Suspense> (usePathname is request data under cacheComponents). */
export function Shell(props: ShellProps) {
  return <ShellFrame pathname={usePathname()} {...props} />;
}

/** Static frame for loading fallbacks (no URL access): nothing highlighted. */
export function StaticShell({ children }: { children: ReactNode }) {
  return <ShellFrame pathname="">{children}</ShellFrame>;
}

/** App frame: navy sidebar (≥ lg), top bar with title / search / theme / alerts, mobile drawer. */
function ShellFrame({ pathname, counts, user, demo, children }: ShellProps & { pathname: string }) {
  const [drawer, setDrawer] = useState(false);
  const { group, title } = titleFor(pathname);
  // close the drawer after navigation (adjust state during render instead of an effect)
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    setDrawer(false);
  }
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawer]);
  const alerts = counts?.alerts ?? 0;
  const canAddOrder = !!user?.roleKey && canAccess(user.roleKey, "/admin/comenzi/noua");
  const canSeeAlerts = !!user?.roleKey && canAccess(user.roleKey, "/admin/alerte");

  return (
    <div className="min-h-dvh">
      <aside className="a-side no-print fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col lg:flex">
        <div className="flex h-[60px] shrink-0 items-center px-5">
          <Link href="/admin" aria-label="AXEL SAFE — Panou control" className="rounded-md text-[var(--side-ink)]">
            <Logo />
          </Link>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-color:rgba(190,210,235,0.18)_transparent] [scrollbar-width:thin]">
          <SideNav pathname={pathname} counts={counts} role={user?.roleKey} />
        </div>
        <UserFoot user={user} />
      </aside>

      {drawer ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Meniu">
          <button type="button" aria-label="Închide meniul" className="absolute inset-0 bg-[var(--a-backdrop)]" onClick={() => setDrawer(false)} />
          <aside className="a-side absolute inset-y-0 left-0 flex w-[min(86vw,300px)] flex-col">
            <div className="flex h-[60px] shrink-0 items-center justify-between px-4">
              <Logo />
              <button type="button" onClick={() => setDrawer(false)} className="grid h-9 w-9 place-items-center rounded-full text-[var(--side-ink-2)] hover:bg-[var(--side-hover)]" aria-label="Închide">
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <SideNav pathname={pathname} counts={counts} onNavigate={() => setDrawer(false)} role={user?.roleKey} />
            </div>
            <UserFoot user={user} />
          </aside>
        </div>
      ) : null}

      <div className="a-shell-main lg:pl-[248px]">
        <header className="a-topbar no-print sticky top-0 z-20">
          <div className="mx-auto flex h-[56px] max-w-[1600px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button type="button" className="a-btn a-btn-ghost a-btn-icon lg:hidden" onClick={() => setDrawer(true)} aria-label="Deschide meniul">
              <Menu size={19} />
            </button>
            <div className="min-w-0 flex-1 leading-tight">
              {group && group !== title ? <p className="truncate text-[0.6875rem] uppercase tracking-[0.1em] text-ink-3">{group}</p> : null}
              <p className="truncate text-[0.9375rem] font-medium text-ink">{title}</p>
            </div>
            <GlobalSearch className="hidden w-[340px] md:block" />
            {canAddOrder ? (
            <Link href="/admin/comenzi/noua" className="a-btn a-btn-primary a-btn-sm hidden sm:inline-flex">
              <Plus size={15} strokeWidth={2} aria-hidden /> Comandă nouă
            </Link>
            ) : null}
            {canSeeAlerts ? (
            <Link href="/admin/alerte" className="a-btn a-btn-ghost a-btn-icon relative" title="Alerte" aria-label={`Alerte${alerts ? `: ${alerts}` : ""}`}>
              <Bell size={17} strokeWidth={1.7} />
              {alerts > 0 ? (
                <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--tone-red-solid)] px-1 font-mono text-[0.625rem] text-white">{alerts > 99 ? "99+" : alerts}</span>
              ) : null}
            </Link>
            ) : null}
            <ThemeIconButton />
          </div>
          <div className="px-4 pb-3 md:hidden">
            <GlobalSearch />
          </div>
          {demo ? (
            <p className="border-t border-line px-4 py-1.5 text-center text-[0.75rem] sm:px-6" style={{ background: "var(--tone-amber-bg)", color: "var(--tone-amber-fg)" }}>
              <strong className="font-semibold">Mod demo</strong> · date de test fictive, modificările nu se salvează
            </p>
          ) : null}
        </header>
        <main className="a-shell-content mx-auto w-full max-w-[1600px] px-4 pb-16 pt-5 sm:px-6 lg:px-7 lg:pt-6">{children}</main>
      </div>
    </div>
  );
}
