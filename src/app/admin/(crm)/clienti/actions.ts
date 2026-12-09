"use server";

import { tms } from "@/lib/tms/store";
import { bool, guard, num, str, type ActionState } from "@/lib/tms/forms";
import type { ClientData } from "@/lib/tms/kinds";
import { savePartnerRecord } from "../parteneri/_shared/partner-io";

const CONTENT = ["invoice", "invoice_cmr", "invoice_cmr_confirmation"] as const;

export async function saveClient(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    return savePartnerRecord<ClientData>({
      store,
      actor,
      kind: "client",
      fd,
      extra: (f, fieldErrors) => {
        const content = str(f, "invoiceContent");
        const caen = str(f, "caen");
        if (caen && !/^\d{3,4}$/.test(caen)) fieldErrors.caen = "Cod CAEN din 3-4 cifre.";
        return {
          prospect: bool(f, "prospect"),
          insured: bool(f, "insured"),
          insuredAmount: num(f, "insuredAmount"),
          insuranceNotes: str(f, "insuranceNotes"),
          penaltyPerDay: num(f, "penaltyPerDay"),
          invoiceContent: content && (CONTENT as readonly string[]).includes(content) ? (content as ClientData["invoiceContent"]) : undefined,
          autoInvoiceSeries: str(f, "autoInvoiceSeries"),
          notifyOrderStatus: bool(f, "notifyOrderStatus"),
          notifyInvoice: bool(f, "notifyInvoice"),
          turnover: num(f, "turnover"),
          caen,
          employees: num(f, "employees"),
        };
      },
    });
  });
}
