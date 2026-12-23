import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archive } from "lucide-react";
import { EventLog, PageHeader, Panel, StatusBadge } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import type { ExpenseData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { archiveExpense } from "../actions";
import { ExpenseForm } from "../ExpenseForm";
import { expenseOptions } from "../options";

export const metadata: Metadata = { title: "Cheltuială" };

const FIELD_LABELS: Record<string, string> = { category: "Categorie", vendorName: "Furnizor", vehicleId: "Vehicul", driverId: "Șofer", date: "Data", amount: "Sumă", currency: "Monedă", vatRate: "TVA", paid: "Plătită", description: "Descriere", expenseType: "Tip", file: "Document", liters: "Litri", odometerKm: "Kilometraj la alimentare" };

export default async function ExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<ExpenseData>(id);
  if (!rec || rec.kind !== "expense") notFound();
  const [opts, events] = await Promise.all([expenseOptions(store), store.events(id)]);
  return (
    <>
      <PageHeader
        title={rec.title || rec.data.category}
        badge={<StatusBadge kind="expense" status={rec.status} />}
        crumbs={[{ href: "/admin/cheltuieli", label: "Cheltuieli" }, { label: rec.data.category }]}
        actions={
          <ActionButton action={archiveExpense} fields={{ id }} confirm="Arhivezi cheltuiala?" className="a-btn a-btn-danger">
            <Archive size={15} /> Arhivează
          </ActionButton>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <ExpenseForm id={id} data={rec.data} {...opts} />
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={FIELD_LABELS} />
        </Panel>
      </div>
    </>
  );
}
