import "server-only";

const BASE = "https://webservicesp.anaf.ro/prod/FCTEL/rest/validare";

type AnafAnswer = { stare?: string; Messages?: { message?: string }[] };
function parseAnaf(text: string): AnafAnswer | null {
  try {
    return JSON.parse(text) as AnafAnswer;
  } catch {
    return null;
  }
}

/** Validează un XML e-Factura la validatorul public ANAF (fără autentificare). FACT1 = factură, FCN = notă de credit. */
export async function validateAtAnaf(xml: string, standard: "FACT1" | "FCN"): Promise<{ ok: boolean; messages: string[] }> {
  try {
    const res = await fetch(`${BASE}/${standard}`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: xml,
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const text = await res.text();
    const json = parseAnaf(text);
    if (!json) return { ok: false, messages: [`Răspuns neașteptat de la ANAF (HTTP ${res.status}): ${text.slice(0, 300)}`] };
    return { ok: json.stare === "ok", messages: (json.Messages ?? []).map((m) => m.message ?? "").filter(Boolean) };
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return { ok: false, messages: [timeout ? "Validatorul ANAF nu a răspuns în 20 de secunde." : `Validatorul ANAF nu poate fi contactat: ${e instanceof Error ? e.message : String(e)}`] };
  }
}
