"use server";

import { revalidatePath } from "next/cache";
import { isAdminDemo } from "@/lib/admin/demo";
import { round5, simplify, type LatLon } from "@/lib/tms/geo";
import { guard, req, type ActionState } from "@/lib/tms/forms";
import type { RouteData, RoutePoint } from "@/lib/tms/kinds";
import { computeRoute, hasTruckProvider } from "@/lib/tms/routing";
import { tms } from "@/lib/tms/store";

export type PreviewInput = { points: { lat: number; lon: number }[]; weightT?: number; heightM?: number; hazmat?: boolean };
export type PreviewResult =
  | { ok: true; geometry: LatLon[]; distanceKm: number; durationMin: number; provider: string; approximate: boolean; truck: boolean; relaxed?: boolean }
  | { ok: false; error: string };

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined);

/** Computes a route for the preview (nothing is saved). */
export async function previewRoute(input: PreviewInput): Promise<PreviewResult> {
  await tms(); // admin session
  try {
    const pts = (Array.isArray(input?.points) ? input.points : []).map((p) => ({ lat: Number(p.lat), lon: Number(p.lon) }));
    const r = await computeRoute(pts, { weightT: num(input.weightT), heightM: num(input.heightM), hazmat: input.hazmat === true });
    return { ok: true, geometry: r.geometry, distanceKm: r.distanceKm, durationMin: r.durationMin, provider: r.provider, approximate: r.approximate, truck: hasTruckProvider(), relaxed: r.relaxed };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Nu am putut calcula ruta." };
  }
}

/** Order form: km between the loading and unloading stops (same provider, no geometry returned). */
export async function kmForStops(points: { lat: number; lon: number }[]): Promise<{ ok: true; km: number; approximate: boolean } | { ok: false; error: string }> {
  const r = await previewRoute({ points });
  return r.ok ? { ok: true, km: Math.round(r.distanceKm), approximate: r.approximate } : r;
}

type Payload = {
  name?: unknown;
  notes?: unknown;
  points?: unknown;
  weightT?: unknown;
  heightM?: unknown;
  hazmat?: unknown;
  geometry?: unknown;
  distanceKm?: unknown;
  durationMin?: unknown;
  provider?: unknown;
  approximate?: unknown;
};

function parsePayload(raw: string): { data?: RouteData; error?: string } {
  let p: Payload;
  try {
    p = JSON.parse(raw) as Payload;
  } catch {
    return { error: "Date invalide." };
  }
  const name = typeof p.name === "string" ? p.name.trim().slice(0, 120) : "";
  if (!name) return { error: "Completează denumirea rutei." };
  const points: RoutePoint[] = [];
  for (const x of Array.isArray(p.points) ? p.points.slice(0, 50) : []) {
    const o = x as Record<string, unknown>;
    const lat = Number(o.lat);
    const lon = Number(o.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    points.push({ lat: round5(lat), lon: round5(lon), label: typeof o.label === "string" && o.label.trim() ? o.label.trim().slice(0, 120) : undefined, locationId: typeof o.locationId === "string" && o.locationId ? o.locationId : undefined });
  }
  if (points.length < 2) return { error: "Adaugă cel puțin două puncte (origine și destinație)." };
  let geometry: LatLon[] | undefined;
  if (Array.isArray(p.geometry)) {
    const g: LatLon[] = [];
    for (const c of p.geometry) if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) g.push([round5(Number(c[0])), round5(Number(c[1]))]);
    if (g.length >= 2) geometry = simplify(g);
  }
  const data: RouteData = {
    name,
    points,
    profile: { type: "truck", weightT: num(p.weightT), heightM: num(p.heightM), hazmat: p.hazmat === true ? true : undefined },
    geometry,
    distanceKm: geometry ? num(p.distanceKm) : undefined,
    durationMin: geometry ? num(p.durationMin) : undefined,
    provider: geometry && typeof p.provider === "string" ? p.provider : undefined,
    approximate: geometry ? p.approximate === true : undefined,
    computedAt: geometry ? new Date().toISOString() : undefined,
    notes: typeof p.notes === "string" && p.notes.trim() ? p.notes.trim().slice(0, 1000) : undefined,
  };
  return { data: JSON.parse(JSON.stringify(data)) as RouteData };
}

export async function saveRoute(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    if (isAdminDemo()) return { error: "Mod demo: ruta nu se salvează" };
    const id = String(fd.get("id") ?? "").trim();
    const { data, error } = parsePayload(req(fd, "payload"));
    if (!data) return { error: error ?? "Date invalide." };
    if (id) {
      await store.update<RouteData>(id, { title: data.name, data, replaceData: true }, actor);
      revalidatePath("/admin/rute");
      revalidatePath(`/admin/rute/${id}`);
      return { ok: true, message: "Ruta a fost salvată." };
    }
    const rec = await store.insert<RouteData>("route", { title: data.name, data }, actor);
    revalidatePath("/admin/rute");
    return { ok: true, message: "Ruta a fost adăugată.", redirectTo: `/admin/rute/${rec.id}` };
  });
}

export async function archiveRoute(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    if (isAdminDemo()) return { error: "Mod demo: ruta nu se salvează" };
    await store.update(req(fd, "id"), { archived: true }, actor);
    revalidatePath("/admin/rute");
    return { ok: true, redirectTo: "/admin/rute" };
  });
}
