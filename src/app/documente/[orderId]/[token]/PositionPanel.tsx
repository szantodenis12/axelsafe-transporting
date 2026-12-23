"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { sendTruckPosition } from "./actions";
import { POSITION_AUTO_MS } from "./shared";

type Msg = { kind: "ok" | "demo" | "error"; text: string } | null;

const when = (iso: string) => {
  const t = new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Bucharest" }); // 2026-12-04 08:00:00
  return `${t.slice(8, 10)}.${t.slice(5, 7)} ${t.slice(11, 16)}`;
};

function geoError(e: GeolocationPositionError): string {
  if (e.code === e.PERMISSION_DENIED) return "Accesul la locație este blocat. Permite locația în setările browserului și încearcă din nou. / Location access is blocked. Allow location in the browser settings and try again.";
  if (e.code === e.TIMEOUT) return "Nu am găsit poziția în 15 secunde. Ieși într-un loc deschis și încearcă din nou. / Could not get your position in 15 s. Move to an open area and try again.";
  return "Poziția nu este disponibilă acum. / Position is not available right now.";
}

export function PositionPanel({ orderId, token, lastAt }: { orderId: string; token: string; lastAt?: string }) {
  const [sentAt, setSentAt] = useState<string | undefined>(lastAt);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const lastSentMs = useRef(lastAt ? Date.parse(lastAt) : 0);
  const sending = useRef(false);

  const submit = useCallback(
    async (pos: GeolocationPosition) => {
      if (sending.current) return;
      sending.current = true;
      setBusy(true);
      try {
        const r = await sendTruckPosition(orderId, token, { lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : undefined });
        if (r.status === "ok") {
          lastSentMs.current = Date.parse(r.at);
          setSentAt(r.at);
          setMsg({ kind: "ok", text: "Poziția a fost trimisă. / Location sent." });
        } else if (r.status === "demo") {
          setMsg({ kind: "demo", text: "Versiune demo: poziția nu se salvează. / Demo: location not saved." });
        } else setMsg({ kind: "error", text: r.message });
      } catch {
        setMsg({ kind: "error", text: "Trimiterea nu a reușit. Încearcă din nou. / Could not send, please try again." });
      } finally {
        sending.current = false;
        setBusy(false);
      }
    },
    [orderId, token],
  );

  function sendNow() {
    if (!("geolocation" in navigator)) {
      setMsg({ kind: "error", text: "Telefonul sau browserul nu oferă locația. / This device or browser has no location support." });
      return;
    }
    setMsg(null);
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => void submit(p),
      (e) => {
        setBusy(false);
        setMsg({ kind: "error", text: geoError(e) });
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  // Automatic mode: watchPosition throttled to one send per 10 minutes + a screen wake lock while the page is open.
  useEffect(() => {
    if (!auto) return;
    if (!("geolocation" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const getLock = async () => {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") lock = await navigator.wakeLock.request("screen");
      } catch {
        lock = null; // optional: not supported or refused
      }
    };
    void getLock();
    const onVisible = () => {
      if (document.visibilityState === "visible" && !cancelled) void getLock();
    };
    document.addEventListener("visibilitychange", onVisible);
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (Date.now() - lastSentMs.current >= POSITION_AUTO_MS) void submit(p);
      },
      (e) => {
        setMsg({ kind: "error", text: geoError(e) });
        if (e.code === e.PERMISSION_DENIED) setAuto(false);
      },
      { enableHighAccuracy: true, timeout: 30_000, maximumAge: 60_000 },
    );
    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(id);
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, [auto, submit]);

  const tone = msg?.kind === "ok" ? "border-green-300 bg-green-50 text-green-900" : msg?.kind === "demo" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-red-300 bg-red-50 text-red-900";

  return (
    <section aria-labelledby="pos" className="mt-4 rounded-2xl border border-[#dde3ee] bg-white p-5 shadow-sm">
      <h2 id="pos" className="text-base font-semibold">
        Poziția camionului / Truck position
      </h2>
      <p className="mt-1 text-sm text-[#5a6577]">Dispecerul vede unde ești și îți poate estima ora de sosire. / Dispatch can see where you are and estimate your arrival.</p>
      <button type="button" onClick={sendNow} disabled={busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0b1528] px-4 py-4 text-base font-semibold text-white transition hover:bg-[#2a62b6] disabled:cursor-not-allowed disabled:opacity-60">
        <MapPin size={20} aria-hidden />
        {busy ? "Se trimite… / Sending…" : "Trimite poziția acum / Send my location"}
      </button>
      <label className="mt-4 flex items-start gap-3 text-sm">
        <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#2a62b6]" />
        <span>
          Trimite automat la 10 minute cât pagina e deschisă
          <span className="block text-xs text-[#5a6577]">Send automatically every 10 minutes while this page is open</span>
        </span>
      </label>
      {auto ? <p className="mt-2 text-xs text-[#5a6577]">Ține pagina deschisă și ecranul aprins. / Keep this page open and the screen on.</p> : null}
      <p className="mt-3 text-sm text-[#344054]">{sentAt ? `Ultima trimitere / Last sent: ${when(sentAt)}` : "Nicio poziție trimisă încă. / No location sent yet."}</p>
      {msg ? (
        <div role={msg.kind === "error" ? "alert" : "status"} className={`mt-3 rounded-xl border p-3 text-sm ${tone}`}>
          {msg.text}
        </div>
      ) : null}
    </section>
  );
}
