"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/admin/auth";
import { DEMO_ACCOUNTING_SUBJECT, FALLBACK_SUBJECT } from "@/lib/admin/session";
import { currentGeneration, validateAuthRequest } from "@/lib/mcp/oauth";
import { CODE_TTL_S, nowS, signToken, type CodePayload } from "@/lib/mcp/tokens";

/** Consent decision. Everything is re-validated here: the hidden fields are not trusted. */
export async function decideConsent(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  const field = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v : null;
  };
  if (!user) redirect("/admin/login");

  const result = await validateAuthRequest(field);
  if (!result.ok) {
    if (!result.redirectable || !result.redirectUri) redirect("/admin");
    const back = new URL(result.redirectUri);
    back.searchParams.set("error", result.error);
    back.searchParams.set("error_description", result.description);
    if (result.state) back.searchParams.set("state", result.state);
    redirect(back.toString());
  }
  const { req } = result;
  const back = new URL(req.redirectUri);
  if (req.state) back.searchParams.set("state", req.state);

  if (field("decision") !== "allow") {
    back.searchParams.set("error", "access_denied");
    back.searchParams.set("error_description", "Utilizatorul a refuzat accesul.");
    redirect(back.toString());
  }

  const cur = await currentGeneration();
  if (!cur) {
    back.searchParams.set("error", "server_error");
    back.searchParams.set("error_description", "Baza de date nu este configurată.");
    redirect(back.toString());
  }
  const sub = user.id ?? (user.role === "accounting" ? DEMO_ACCOUNTING_SUBJECT : FALLBACK_SUBJECT);
  const payload: CodePayload = { t: "code", exp: nowS() + CODE_TTL_S, cid: req.client.clientId, ru: req.redirectUri, cc: req.codeChallenge, sub, g: cur.generation, sc: req.scope };
  back.searchParams.set("code", await signToken(payload));
  redirect(back.toString());
}
