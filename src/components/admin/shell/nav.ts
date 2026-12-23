import {
  AlertTriangle,
  BadgeEuro,
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  FileInput,
  FileSpreadsheet,
  FileText,
  Inbox,
  KanbanSquare,
  LayoutDashboard,
  MapPin,
  Receipt,
  Route,
  ScrollText,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  Wallet,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { canAccess } from "@/lib/admin/access";
import type { UserRole } from "@/lib/leads/schema";

/**
 * Admin navigation — grouped like Quick Cargo (the team uses all of it), Romanian labels.
 * Items with children open (animated) to show their pages. `count` keys are filled by the shell (ShellData).
 */
export type NavLeaf = {
  href: string;
  label: string;
  count?: string;
  /** Extra path prefixes that mark this item active. */
  match?: string[];
  /** Prefixes that belong to a sibling and must not mark this one. */
  not?: string[];
};
export type NavItem = NavLeaf & { key: string; icon: LucideIcon; children?: NavLeaf[] };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    label: "Navigare",
    items: [
      { key: "dashboard", href: "/admin", label: "Panou control", icon: LayoutDashboard },
      { key: "tasks", href: "/admin/taskuri", label: "Panou task-uri", icon: KanbanSquare, count: "tasks" },
      { key: "planner", href: "/admin/planificator", label: "Planificator", icon: CalendarDays },
    ],
  },
  {
    label: "Gestiune",
    items: [
      {
        key: "quotes",
        href: "/admin/cotatii",
        label: "Cotații",
        icon: ClipboardList,
        children: [
          { href: "/admin/cotatii/noua", label: "Adaugă cotație" },
          { href: "/admin/cotatii", label: "Toate cotațiile", not: ["/admin/cotatii/noua"] },
        ],
      },
      {
        key: "orders",
        href: "/admin/comenzi",
        label: "Comenzi",
        icon: Truck,
        count: "ordersActive",
        children: [
          { href: "/admin/comenzi/noua", label: "Adaugă comandă" },
          { href: "/admin/comenzi", label: "Toate comenzile", count: "ordersActive", not: ["/admin/comenzi/noua", "/admin/comenzi/nefacturate", "/admin/comenzi/documente-lipsa"] },
          { href: "/admin/comenzi/nefacturate", label: "Comenzi nefacturate" },
          { href: "/admin/comenzi/documente-lipsa", label: "Comenzi cu documente lipsă" },
        ],
      },
      {
        key: "cmr",
        href: "/admin/cmr",
        label: "CMR",
        icon: ScrollText,
        children: [
          { href: "/admin/cmr/noua", label: "Adaugă CMR" },
          { href: "/admin/cmr", label: "Toate CMR-urile", not: ["/admin/cmr/noua"] },
        ],
      },
      {
        key: "routes",
        href: "/admin/rute",
        label: "Rute",
        icon: Route,
        children: [
          { href: "/admin/rute/noua", label: "Adaugă rută" },
          { href: "/admin/rute", label: "Toate rutele", not: ["/admin/rute/noua"] },
        ],
      },
    ],
  },
  {
    label: "Financiar",
    items: [
      {
        key: "invoices",
        href: "/admin/facturi",
        label: "Facturi clienți",
        icon: FileText,
        count: "invoicesOverdue",
        children: [
          { href: "/admin/facturi/noua", label: "Adaugă factură" },
          { href: "/admin/facturi", label: "Toate facturile", count: "invoicesOverdue", not: ["/admin/facturi/noua"] },
        ],
      },
      {
        key: "carrierInvoices",
        href: "/admin/facturi-transportatori",
        label: "Facturi transportatori",
        icon: FileInput,
        children: [
          { href: "/admin/facturi-transportatori/noua", label: "Adaugă factură" },
          { href: "/admin/facturi-transportatori", label: "Toate facturile", not: ["/admin/facturi-transportatori/noua"] },
        ],
      },
      {
        key: "vendorInvoices",
        href: "/admin/facturi-furnizori",
        label: "Facturi furnizori",
        icon: Receipt,
        children: [
          { href: "/admin/facturi-furnizori/noua", label: "Adaugă factură" },
          { href: "/admin/facturi-furnizori", label: "Toate facturile", not: ["/admin/facturi-furnizori/noua"] },
        ],
      },
      { key: "payments", href: "/admin/incasari", label: "Încasări și plăți", icon: Wallet },
      { key: "efactura", href: "/admin/e-factura", label: "ANAF (e-Factura)", icon: FileCheck2, count: "efactura" },
    ],
  },
  {
    label: "Parteneri",
    items: [
      { key: "clients", href: "/admin/clienti", label: "Clienți", icon: Building2 },
      { key: "carriers", href: "/admin/transportatori", label: "Transportatori", icon: Truck },
    ],
  },
  {
    // cerut de client (14.12.2026): la Parteneri rămân doar clienții și transportatorii
    label: "Evidențe",
    items: [
      { key: "vendors", href: "/admin/furnizori", label: "Furnizori", icon: Warehouse },
      { key: "locations", href: "/admin/locatii", label: "Locații salvate", icon: MapPin },
      { key: "customs", href: "/admin/puncte-vamale", label: "Puncte vamale", icon: ShieldCheck },
    ],
  },
  {
    label: "Management intern",
    items: [
      { key: "fleet", href: "/admin/flota", label: "Flotă", icon: Truck },
      { key: "drivers", href: "/admin/angajati", label: "Angajați", icon: Users },
      { key: "expenses", href: "/admin/cheltuieli", label: "Cheltuieli", icon: BadgeEuro },
      { key: "incidents", href: "/admin/incidente", label: "Incidente", icon: AlertTriangle },
    ],
  },
  {
    label: "Rapoarte",
    items: [{ key: "reports", href: "/admin/rapoarte", label: "Rapoarte", icon: BarChart3 }],
  },
  {
    label: "CRM",
    items: [
      { key: "leads", href: "/admin/leads", label: "Cereri de pe site", icon: Inbox, count: "leadsNew" },
      { key: "siteCarriers", href: "/admin/carriers", label: "Înscrieri transportatori", icon: ShieldCheck },
    ],
  },
  {
    label: "Utilitare",
    items: [
      { key: "alerts", href: "/admin/alerte", label: "Alerte", icon: AlertTriangle, count: "alerts" },
      { key: "fx", href: "/admin/curs-valutar", label: "Curs valutar", icon: BadgeEuro },
      { key: "check", href: "/admin/verificare", label: "Verificare ANAF / VIES", icon: ShieldCheck },
      { key: "io", href: "/admin/import-export", label: "Import / Export", icon: FileSpreadsheet },
    ],
  },
  {
    label: "Setări",
    items: [
      {
        key: "settings",
        href: "/admin/setari",
        label: "Setări",
        icon: Settings,
        children: [
          { href: "/admin/setari", label: "Configurări companie", not: ["/admin/setari/"] },
          { href: "/admin/setari/serii", label: "Serii documente" },
          { href: "/admin/setari/utilizatori", label: "Utilizatori" },
          { href: "/admin/setari/nomenclatoare", label: "Nomenclatoare" },
          { href: "/admin/setari/sabloane", label: "Șabloane e-mail și termeni" },
        ],
      },
      { key: "tools", href: "/admin/setari/sistem", label: "Stare sistem", icon: Wrench },
    ],
  },
];

/** NAV limited to what a role may open (empty groups / parents dropped). */
export function navFor(role: UserRole | undefined): NavGroup[] {
  if (!role || role !== "accounting") return NAV;
  return NAV.map((g) => ({
    ...g,
    items: g.items
      .map((item) => (item.children ? { ...item, children: item.children.filter((c) => canAccess(role, c.href)) } : item))
      .filter((item) => canAccess(role, item.href) && (!item.children || item.children.length > 0)),
  })).filter((g) => g.items.length > 0);
}

export function isActive(pathname: string, leaf: NavLeaf): boolean {
  if (!pathname) return false;
  if (leaf.not?.some((p) => pathname.startsWith(p))) return false;
  if (leaf.href === "/admin") return pathname === "/admin";
  return [leaf.href, ...(leaf.match ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** An item with children is active when any of its pages is. */
export function isItemActive(pathname: string, item: NavItem): boolean {
  return item.children ? item.children.some((c) => isActive(pathname, c)) : isActive(pathname, item);
}

/** Title for the top bar: section + page. */
export function titleFor(pathname: string): { group?: string; title: string } {
  for (const g of NAV) {
    for (const item of g.items) {
      if (item.children) {
        const child = item.children.filter((c) => isActive(pathname, c)).sort((x, y) => y.href.length - x.href.length)[0];
        if (child) return { group: item.label, title: child.label };
      } else if (isActive(pathname, item)) return { group: g.label !== item.label ? g.label : undefined, title: item.label };
    }
  }
  return { title: "Platformă" };
}
