import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { tms } from "@/lib/tms/store";
import { EmployeeForm } from "../EmployeeForm";

export const metadata: Metadata = { title: "Adaugă angajat" };

export default async function NewEmployeePage() {
  await tms();
  return (
    <>
      <PageHeader title="Adaugă angajat" crumbs={[{ href: "/admin/angajati", label: "Angajați" }, { label: "Adaugă" }]} />
      <EmployeeForm />
    </>
  );
}
