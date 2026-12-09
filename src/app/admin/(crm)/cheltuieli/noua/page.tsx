import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { tms } from "@/lib/tms/store";
import { ExpenseForm } from "../ExpenseForm";
import { expenseOptions } from "../options";

export const metadata: Metadata = { title: "Adaugă cheltuială" };

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { store } = await tms();
  const opts = await expenseOptions(store);
  const vehicleId = typeof sp.vehicleId === "string" ? sp.vehicleId : undefined;
  return (
    <>
      <PageHeader title="Adaugă cheltuială" crumbs={[{ href: "/admin/cheltuieli", label: "Cheltuieli" }, { label: "Adaugă" }]} />
      <ExpenseForm {...opts} data={vehicleId ? { vehicleId, expenseType: "direct" } : undefined} />
    </>
  );
}
