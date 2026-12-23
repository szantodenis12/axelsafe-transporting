import { Panel } from "@/components/admin/kit";
import { ActionForm, SubmitButton } from "@/components/admin/kit/client";
import { getAlertTasksEnabled } from "@/lib/tms/alert-tasks";
import type { TmsStore } from "@/lib/tms/types";
import { saveAlertTasksSetting } from "./actions";

export async function AlertTasksCard({ store }: { store: TmsStore }) {
  const enabled = await getAlertTasksEnabled(store);
  return (
    <Panel title="Task-uri din alerte" subtitle="Alertele importante (documente expirate, facturi depășite, curse întârziate) devin task-uri automate, o singură dată per alertă." className="lg:col-span-2">
      <ActionForm action={saveAlertTasksSetting} className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
          <input type="checkbox" name="enabled" defaultChecked={enabled} className="a-check" /> Creează task-uri automat din alerte
        </label>
        <SubmitButton>Salvează</SubmitButton>
      </ActionForm>
    </Panel>
  );
}
