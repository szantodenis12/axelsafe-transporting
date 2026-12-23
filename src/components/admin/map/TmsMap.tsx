"use client";

/**
 * Reusable Leaflet map (no react-leaflet). Leaflet is imported inside useEffect, so nothing runs on the server.
 * Markers are CSS circles (L.divIcon) — no external images. Tiles follow the admin theme (OSM; darkened with a CSS filter in the dark theme).
 */
import "leaflet/dist/leaflet.css";
import "./tms-map.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { useTheme } from "@/components/admin/shell/ThemeToggle";
import type { Tone } from "@/lib/tms/status";

export type MapMarker = {
  id: string;
  lat: number;
  lon: number;
  kind: "load" | "unload" | "truck" | "waypoint";
  label: string;
  /** Extra popup lines. */
  details?: string[];
  href?: string;
  hrefLabel?: string;
  tone?: Tone;
  /** Short text inside a waypoint pin (e.g. "1", "A"). */
  text?: string;
  /** Highlight (real position). */
  live?: boolean;
};
export type MapLine = { id: string; points: [number, number][]; tone: Tone; dashed?: boolean; weight?: number };

export type TmsMapProps = {
  markers?: MapMarker[];
  polylines?: MapLine[];
  fitBounds?: boolean;
  /** Refit whenever this key changes (default: only on first draw). */
  fitKey?: string;
  height?: number | string;
  onMapClick?: (lat: number, lon: number) => void;
  draggableWaypoints?: boolean;
  onWaypointMove?: (id: string, lat: number, lon: number) => void;
  ariaLabel?: string;
  className?: string;
};

const GLYPH: Record<MapMarker["kind"], string> = {
  load: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  unload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>',
  truck: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 6h13v11H1zM14 10h5l4 4v3h-9zM6 20a2 2 0 100-4 2 2 0 000 4zM18 20a2 2 0 100-4 2 2 0 000 4z"/></svg>',
  waypoint: "",
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

const TILES = {
  light: { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: "© OpenStreetMap contributors", subdomains: "abc" },
  // CARTO's dark basemap now requires an API key: use the same OSM tiles, darkened with a CSS filter (tms-map.css)
  dark: { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: "© OpenStreetMap contributors", subdomains: "abc" },
} as const;

function popupEl(m: MapMarker): HTMLElement {
  const root = document.createElement("div");
  const t = document.createElement("span");
  t.className = "tms-pop-title";
  t.textContent = m.label;
  root.appendChild(t);
  for (const d of m.details ?? []) {
    const l = document.createElement("span");
    l.className = "tms-pop-line";
    l.textContent = d;
    root.appendChild(l);
  }
  if (m.href) {
    const a = document.createElement("a");
    a.href = m.href;
    a.textContent = m.hrefLabel ?? "Deschide";
    if (/^https?:/.test(m.href)) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    root.appendChild(a);
  }
  return root;
}

export function TmsMap({ markers = [], polylines = [], fitBounds = true, fitKey = "", height = 380, onMapClick, draggableWaypoints, onWaypointMove, ariaLabel = "Hartă", className = "" }: TmsMapProps) {
  const { theme } = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const [L, setL] = useState<typeof Leaflet | null>(null);
  // Bumped every time a Leaflet map instance is created. Next 16 keeps visited routes alive in a hidden <Activity>:
  // effects are cleaned up when you leave (map.remove()) and re-run when you come back, creating a NEW map — `L` is
  // unchanged then, so without this counter the tile + marker effects would not re-run and the map would stay empty.
  const [mapGen, setMapGen] = useState(0);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const tileRef = useRef<Leaflet.TileLayer | null>(null);
  const layerRef = useRef<Leaflet.LayerGroup | null>(null);
  const fittedRef = useRef<string | null>(null);
  const clickRef = useRef(onMapClick);
  const moveRef = useRef(onWaypointMove);
  useEffect(() => {
    clickRef.current = onMapClick;
    moveRef.current = onWaypointMove;
  });

  // load Leaflet + create the map once (client only)
  useEffect(() => {
    let disposed = false;
    let ro: ResizeObserver | null = null;
    (async () => {
      const mod = await import("leaflet");
      const lib = ((mod as unknown as { default?: typeof Leaflet }).default ?? mod) as typeof Leaflet;
      if (disposed || !host.current) return;
      const map = lib.map(host.current, { zoomControl: true, attributionControl: true, worldCopyJump: true }).setView([46, 15], 4);
      map.attributionControl.setPrefix(false);
      map.on("click", (e: Leaflet.LeafletMouseEvent) => clickRef.current?.(e.latlng.lat, e.latlng.lng));
      layerRef.current = lib.layerGroup().addTo(map);
      mapRef.current = map;
      ro = new ResizeObserver(() => map.invalidateSize());
      ro.observe(host.current);
      setL(lib);
      setMapGen((g) => g + 1);
    })();
    return () => {
      disposed = true;
      ro?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerRef.current = null;
      fittedRef.current = null;
    };
  }, []);

  // tiles follow the theme
  useEffect(() => {
    const map = mapRef.current;
    if (!L || !map) return;
    tileRef.current?.remove();
    const t = TILES[theme];
    tileRef.current = L.tileLayer(t.url, { attribution: t.attribution, subdomains: t.subdomains, maxZoom: 19 }).addTo(map);
    tileRef.current.bringToBack();
  }, [L, theme, mapGen]);

  // markers + lines
  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!L || !map || !group) return;
    group.clearLayers();
    const bounds: [number, number][] = [];
    for (const l of polylines) {
      if (l.points.length < 2) continue;
      L.polyline(l.points, { weight: l.weight ?? 4, opacity: 0.85, dashArray: l.dashed ? "8 8" : undefined, interactive: false, className: `tms-line tms-line-${l.tone}` }).addTo(group);
      bounds.push(...l.points);
    }
    for (const m of markers) {
      const color = `var(--tone-${m.tone ?? (m.kind === "load" ? "green" : m.kind === "unload" ? "red" : m.kind === "truck" ? "blue" : "violet")}-solid)`;
      const size = m.kind === "truck" ? 30 : 24;
      const icon = L.divIcon({
        className: "",
        html: `<div class="tms-pin tms-pin-${m.kind}${m.live ? " tms-pin-live" : ""}" style="--c:${color}">${m.text ? esc(m.text) : GLYPH[m.kind]}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -size / 2],
      });
      const drag = !!draggableWaypoints && m.kind === "waypoint";
      const mk = L.marker([m.lat, m.lon], { icon, title: m.label, alt: m.label, draggable: drag, keyboard: true, zIndexOffset: m.kind === "truck" ? 1000 : 0 }).addTo(group);
      mk.bindPopup(popupEl(m), { maxWidth: 260 });
      if (drag) mk.on("dragend", () => {
        const p = mk.getLatLng();
        moveRef.current?.(m.id, p.lat, p.lng);
      });
      bounds.push([m.lat, m.lon]);
    }
    const key = `${fitKey}`;
    if (fitBounds && bounds.length && fittedRef.current !== key) {
      fittedRef.current = key;
      if (bounds.length === 1) map.setView(bounds[0], 9);
      else map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
    }
  }, [L, markers, polylines, fitBounds, fitKey, draggableWaypoints, mapGen]);

  return (
    <div className={`tms-map ${className}`} style={{ height }}>
      <div ref={host} role="region" aria-label={ariaLabel} style={{ height: "100%" }} />
    </div>
  );
}
