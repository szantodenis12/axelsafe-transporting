/** Labels for routes. Isomorphic. */
export const fmtDuration = (min?: number | null) => (min == null ? "—" : `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, "0")} min`);
export const PROVIDER_LABEL: Record<string, string> = { valhalla: "Valhalla (camion)", ors: "OpenRouteService (camion)", "osrm-demo": "OSRM demo (autoturism)", openrouteservice: "OpenRouteService (camion)", osrm: "OSRM demo (autoturism)" };
