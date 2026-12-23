import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { hasTruckProvider } from "@/lib/tms/routing";
import { tms } from "@/lib/tms/store";
import { loadLocationPicks } from "../_locations";
import { RouteEditor } from "../RouteEditor";

export const metadata: Metadata = { title: "Rută nouă" };

export default async function NewRoutePage() {
  const { store } = await tms();
  const locations = await loadLocationPicks(store);
  return (
    <>
      <PageHeader title="Rută nouă" crumbs={[{ href: "/admin/rute", label: "Rute" }, { label: "Rută nouă" }]} />
      <RouteEditor locations={locations} truckProvider={hasTruckProvider()} />
    </>
  );
}
