import { Tabs } from "@/components/admin/kit";

const TABS = [
  { key: "companie", label: "Companie", href: "/admin/setari" },
  { key: "serii", label: "Serii documente", href: "/admin/setari/serii" },
  { key: "utilizatori", label: "Utilizatori", href: "/admin/setari/utilizatori" },
  { key: "nomenclatoare", label: "Nomenclatoare", href: "/admin/setari/nomenclatoare" },
  { key: "sabloane", label: "Șabloane", href: "/admin/setari/sabloane" },
  { key: "integrari", label: "Integrări", href: "/admin/setari/integrari" },
  { key: "sistem", label: "Stare sistem", href: "/admin/setari/sistem" },
];

/** Navigation between the Setări sections (link tabs, scrolls horizontally at 390 px). */
export function SetariTabs({ active }: { active: "companie" | "serii" | "utilizatori" | "nomenclatoare" | "sabloane" | "integrari" | "sistem" }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <Tabs tabs={TABS} active={active} />
    </div>
  );
}
