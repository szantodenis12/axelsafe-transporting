import { Panel } from "@/components/admin/kit";
import { ActionForm, SubmitButton } from "@/components/admin/kit/client";
import { getGpsAutoStatus } from "@/lib/tms/auto-status";
import type { TmsStore } from "@/lib/tms/types";
import { saveGpsAutoStatusSetting } from "./actions";

export async function GpsAutoStatusCard({ store }: { store: TmsStore }) {
  const s = await getGpsAutoStatus(store);
  return (
    <Panel title="Status automat din GPS" subtitle="Când sosește o poziție, statusul comenzii avansează singur: intrare la încărcare → În desfășurare, ieșire din încărcare → Marfă încărcată, oprire la descărcare → Marfă descărcată. Nu se merge niciodată înapoi, iar comenzile finalizate sau blocate nu sunt atinse." className="lg:col-span-2">
      <ActionForm action={saveGpsAutoStatusSetting} className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
            <input type="checkbox" name="enabled" defaultChecked={s.enabled} className="a-check" /> Schimbă automat statusul comenzilor după poziția GPS
          </label>
          <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
            Rază oprire (km)
            <input type="number" name="radiusKm" defaultValue={s.radiusKm} min={0.2} max={25} step={0.1} className="a-input a-input-sm w-[90px]" />
          </label>
        </div>
        <SubmitButton>Salvează</SubmitButton>
      </ActionForm>
    </Panel>
  );
}
