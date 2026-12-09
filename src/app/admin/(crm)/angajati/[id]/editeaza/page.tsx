import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import type { DriverData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { EmployeeForm } from "../../EmployeeForm";

export const metadata: Metadata = { title: "Modifică angajat" };

export default async function EditEmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<DriverData>(id);
  if (!rec || rec.kind !== "driver") notFound();
  return (
    <>
      <PageHeader title={`Modifică ${rec.data.name}`} crumbs={[{ href: "/admin/angajati", label: "Angajați" }, { href: `/admin/angajati/${id}`, label: rec.data.name }, { label: "Modifică" }]} />
      <EmployeeForm id={id} data={rec.data} />
    </>
  );
}
