import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/admin/kit/client";
import type { VendorData } from "@/lib/tms/kinds";
import type { IdentityDefaults } from "../parteneri/_shared/PartnerFormParts";
import { BanksSection, ContactsSection, CorrespondenceSection, GeneralSection, NotesSection, PaymentSection } from "../parteneri/_shared/PartnerSections";
import { saveVendor } from "./actions";

export function VendorForm({ id, data, prefill }: { id?: string; data?: Partial<VendorData>; prefill?: IdentityDefaults }) {
  const d: Partial<VendorData> = data ?? {};
  return (
    <ActionForm action={saveVendor} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <GeneralSection d={d} prefill={prefill} withSource={false} />
      <CorrespondenceSection d={d} />
      <PaymentSection d={d} defaultVat={21} defaultDays={30} />
      <ContactsSection d={d} />
      <BanksSection d={d} />
      <NotesSection d={d} />
      <div className="flex items-center justify-end gap-2">
        <Link href={id ? `/admin/furnizori/${id}` : "/admin/furnizori"} className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Adaugă furnizorul"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
