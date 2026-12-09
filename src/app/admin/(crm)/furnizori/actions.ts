"use server";

import { tms } from "@/lib/tms/store";
import { guard, type ActionState } from "@/lib/tms/forms";
import type { VendorData } from "@/lib/tms/kinds";
import { savePartnerRecord } from "../parteneri/_shared/partner-io";

export async function saveVendor(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    return savePartnerRecord<VendorData>({ store, actor, kind: "vendor", fd, extra: () => ({}) });
  });
}
