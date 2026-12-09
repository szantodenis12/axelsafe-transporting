"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { clean, guard, isIsoDate, req, rowNum, str, type ActionState } from "@/lib/tms/forms";
import type { CmrData } from "@/lib/tms/kinds";
import { defaultSeries, nextDocNumber } from "@/lib/tms/settings";
import { fail, indexedRows } from "../comenzi/_components/parse";

const party = (fd: FormData, p: string) => clean({ name: str(fd, `${p}.name`) ?? "", address: str(fd, `${p}.address`), country: str(fd, `${p}.country`) });

export async function saveCmr(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = str(fd, "id");
    const fieldErrors: Record<string, string> = {};
    const sender = party(fd, "sender");
    const consignee = party(fd, "consignee");
    if (!sender.name) fieldErrors["sender.name"] = "Completează expeditorul.";
    if (!consignee.name) fieldErrors["consignee.name"] = "Completează destinatarul.";
    const pickupDate = str(fd, "pickup.date");
    if (pickupDate && !isIsoDate(pickupDate)) fieldErrors["pickup.date"] = "Dată invalidă.";
    const goods = indexedRows(fd, "goods")
      .map(({ r }) => r)
      .filter((r) => r.nature || r.packages || r.grossKg || r.packaging || r.volumeM3)
      .map((r) => clean({ packages: rowNum(r, "packages"), packaging: r.packaging || undefined, nature: r.nature || undefined, grossKg: rowNum(r, "grossKg"), volumeM3: rowNum(r, "volumeM3") }));
    if (!goods.length) fieldErrors["goods.0.nature"] = "Adaugă cel puțin o marfă.";
    if (Object.keys(fieldErrors).length) return fail(fieldErrors);

    const data = clean<CmrData>({
      orderId: str(fd, "orderId"),
      sender,
      consignee,
      pickup: clean({ place: str(fd, "pickup.place"), country: str(fd, "pickup.country"), date: pickupDate }),
      delivery: clean({ place: str(fd, "delivery.place"), country: str(fd, "delivery.country") }),
      carrierName: str(fd, "carrierName"),
      carrierAddress: str(fd, "carrierAddress"),
      plate: str(fd, "plate"),
      driverName: str(fd, "driverName"),
      senderInstructions: str(fd, "senderInstructions"),
      documentsHanded: str(fd, "documentsHanded"),
      goods,
      specialAgreements: str(fd, "specialAgreements"),
      otherParticulars: str(fd, "otherParticulars"),
      cashOnDelivery: str(fd, "cashOnDelivery"),
      issuedIn: str(fd, "issuedIn"),
      issuedOn: str(fd, "issuedOn"),
    });
    if (id) {
      const ex = await store.get<CmrData>(id);
      if (!ex || ex.kind !== "cmr") return { error: "CMR-ul nu există." };
      await store.update<CmrData>(id, { title: `${ex.number} · ${sender.name} → ${consignee.name}`, data, replaceData: true }, actor);
      revalidatePath("/admin/cmr");
      revalidatePath(`/admin/cmr/${id}`);
      return { ok: true, message: "CMR-ul a fost salvat." };
    }
    const number = await nextDocNumber(store, "cmr", await defaultSeries(store, "cmr"));
    const rec = await store.insert<CmrData>("cmr", { number, title: `${number} · ${sender.name} → ${consignee.name}`, data }, actor);
    revalidatePath("/admin/cmr");
    return { ok: true, message: `CMR ${number} a fost creat.`, redirectTo: `/admin/cmr/${rec.id}` };
  });
}

export async function archiveCmr(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    await store.update(req(fd, "id"), { archived: true }, actor);
    revalidatePath("/admin/cmr");
    return { ok: true, redirectTo: "/admin/cmr" };
  });
}
