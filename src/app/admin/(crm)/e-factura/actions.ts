"use server";

import { revalidatePath } from "next/cache";
import { isAdminDemo } from "@/lib/admin/demo";
import { AnafNotConnectedError, disconnect, isAnafConfigured } from "@/lib/anaf/oauth";
import { createFromUnmatched, dismissUnmatched, refreshInvoiceRec, sendInvoiceRec, sendPendingInvoices, syncReceivedInvoices, validateInvoiceRec, type StepResult } from "@/lib/anaf/service";
import { guard, req, type ActionState } from "@/lib/tms/forms";
import type { InvoiceData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { assertUnlocked, isLocked } from "@/lib/tms/lock";

const DEMO_MSG = "Mod demo: nu se trimite nimic la ANAF.";

const refresh = (id?: string) => {
  revalidatePath("/admin/e-factura");
  revalidatePath("/admin/facturi");
  if (id) revalidatePath(`/admin/facturi/${id}`);
  revalidatePath("/admin/facturi-transportatori");
  revalidatePath("/admin/facturi-furnizori");
};

/** Admin and accounting only (dispatchers see the page but cannot act). */
async function context() {
  const ctx = await tms();
  if (ctx.user.role === "dispatcher") throw new Error("Nu ai drepturi pentru e-Factura.");
  return ctx;
}

const detail = (r: StepResult): ActionState => {
  const list = (r.messages ?? []).slice(0, 6).join("\n");
  return r.ok ? { ok: true, message: r.message } : { error: list ? `${r.message}\n${list}` : r.message };
};

/** Maps "not connected" to a friendly action error instead of the generic one. */
async function run(fn: () => Promise<ActionState>): Promise<ActionState> {
  return guard(async () => {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof AnafNotConnectedError) return { error: err.message };
      throw err;
    }
  });
}

/** `mutates`: validate / send write to the invoice, so a locked (paid / already sent) one is owner-only. The ANAF status refresh is system-driven and always allowed. */
async function invoiceOf(id: string, mutates = true) {
  const { store, actor, user } = await context();
  const inv = await store.get<InvoiceData>(id);
  if (!inv || inv.kind !== "invoice") throw new Error("Factura nu a fost găsită.");
  if (mutates) assertUnlocked(user, "invoice", inv);
  return { store, actor, inv };
}

export async function validateInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { store, actor, inv } = await invoiceOf(req(fd, "id"));
    const r = await validateInvoiceRec(store, actor, inv, !isAdminDemo());
    refresh(inv.id);
    return detail(r);
  });
}

export async function sendInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { store, actor, inv } = await invoiceOf(req(fd, "id"));
    if (isAdminDemo()) return { ok: true, message: DEMO_MSG };
    const r = await sendInvoiceRec(store, actor, inv);
    refresh(inv.id);
    return detail(r);
  });
}

export async function refreshInvoiceStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { store, actor, inv } = await invoiceOf(req(fd, "id"), false);
    if (isAdminDemo()) return { ok: true, message: DEMO_MSG };
    const r = await refreshInvoiceRec(store, actor, inv);
    refresh(inv.id);
    return detail(r);
  });
}

export async function sendPending(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  void _fd;
  return run(async () => {
    const { store, actor, user } = await context();
    if (isAdminDemo()) return { ok: true, message: DEMO_MSG };
    // non-owners must not touch locked (e.g. already paid) invoices
    const r = await sendPendingInvoices(store, actor, user.isOwner ? undefined : (inv) => !isLocked("invoice", inv));
    refresh();
    if (!r.sent && !r.failed) return { ok: true, message: "Nu există facturi netrimise." };
    const tail = r.remaining ? ` Au mai rămas ${r.remaining}: apasă din nou.` : "";
    if (r.failed) return { error: `${r.sent} trimise, ${r.failed} cu probleme.${tail}\n${r.errors.slice(0, 5).join("\n")}` };
    return { ok: true, message: `${r.sent} facturi trimise în SPV.${tail}` };
  });
}

export async function syncReceived(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  void _fd;
  return run(async () => {
    const { store, actor } = await context();
    if (isAdminDemo()) return { ok: true, message: DEMO_MSG };
    const r = await syncReceivedInvoices(store, actor);
    refresh();
    return { ok: true, message: `Sincronizare încheiată: ${r.imported} importate, ${r.unmatched} de asociat${r.remaining ? `, ${r.remaining} rămase` : ""}.` };
  });
}

export async function createReceivedInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { store, actor } = await context();
    if (isAdminDemo()) return { ok: true, message: DEMO_MSG };
    const as = req(fd, "as") === "vendor" ? "vendor" : "carrier";
    const id = await createFromUnmatched(store, actor, req(fd, "messageId"), as);
    refresh();
    return { ok: true, message: as === "carrier" ? "Factura a fost adăugată la facturile transportatorilor." : "Factura a fost adăugată la facturile furnizorilor.", redirectTo: `/admin/${as === "carrier" ? "facturi-transportatori" : "facturi-furnizori"}/${id}` };
  });
}

export async function dismissReceivedInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { store, actor } = await context();
    if (isAdminDemo()) return { ok: true, message: DEMO_MSG };
    await dismissUnmatched(store, actor, req(fd, "messageId"));
    refresh();
    return { ok: true, message: "Factura a fost scoasă din listă." };
  });
}

export async function disconnectAnaf(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  void _fd;
  return run(async () => {
    const { store, actor } = await context();
    if (isAdminDemo()) return { ok: true, message: DEMO_MSG };
    if (!isAnafConfigured()) return { error: "ANAF nu este configurat." };
    await disconnect(store, actor);
    refresh();
    return { ok: true, message: "Conexiunea cu SPV a fost ștearsă." };
  });
}
