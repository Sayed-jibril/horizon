import React, { useMemo, useState } from "react";
import type { LayerKey, Market, RegionProperties, Waterpoint } from "../types";

interface Props {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cleanedWorldFeatures: Array<{ rawName: string; iso: string; cleanGeom: any; centroid: [number, number] }>;
  regions: RegionProperties[];
  activeLayer: LayerKey;
  dekadIdx: number;
  selectedRegionId: string | null;
  theme: "dark" | "light";
  showWaterpoints: boolean;
  showMarkets: boolean;
  waterpoints: Waterpoint[];
  markets: Market[];
  getAdjustedValue: (r: RegionProperties, layer: LayerKey, dekad: number) => number;
  classifyMetric: (layer: LayerKey, val: number) => { color: string; status: string };
  synthesizeCountryMetrics: (iso: string, name: string, centroid: [number, number]) => RegionProperties;
  onSelectCountry: (reg: RegionProperties) => void;
}

const W = 1000;
const H = 500;

function projX(lon: number): number {
  return ((lon + 180) / 360) * W;
}

function projY(lat: number): number {
  const clamped = Math.max(-85, Math.min(85, lat));
  return ((90 - clamped) / 180) * H;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function geomToSvgPath(geom: any): string {
  if (!geom) return "";
  const polys =
    geom.type === "Polygon"
      ? [geom.coordinates]
      : geom.type === "MultiPolygon"
      ? geom.coordinates
      : [];
  const parts: string[] = [];
  for (const poly of polys) {
    for (const ring of poly) {
      if (!ring || ring.length < 3) continue;
      const step = ring.length > 160 ? 2 : 1;
      let cmd = "";
      for (let i = 0; i < ring.length; i += step) {
        const [lon, lat] = ring[i];
        const x = projX(lon).toFixed(1);
        const y = projY(lat).toFixed(1);
        cmd += i === 0 ? `M${x},${y}` : `L${x},${y}`;
      }
      parts.push(`${cmd}Z`);
    }
  }
  return parts.join(" ");
}

/**
 * Interactive 2D SVG World Map fallback rendered automatically when WebGL
 * is disabled or blocked in the user's browser.
 */
export const FallbackMap2D: React.FC<Props> = ({
  cleanedWorldFeatures,
  regions,
  activeLayer,
  dekadIdx,
  selectedRegionId,
  theme,
  showWaterpoints,
  showMarkets,
  waterpoints,
  markets,
  getAdjustedValue,
  classifyMetric,
  synthesizeCountryMetrics,
  onSelectCountry,
}) => {
  const [zoom, setZoom] = useState(1.15);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 12 });
  const [dragStart, setDragStart] = useState<{ x: number; y: number; px: number; py: number } | null>(null);
  const [hoverTip, setHoverTip] = useState<{ x: number; y: number; name: string; info: string; color: string } | null>(null);

  const countryItems = useMemo(() => {
    const byIso = new Map<string, RegionProperties>();
    regions.forEach((r) => byIso.set(String(r.iso_num), r));
    return cleanedWorldFeatures.map((item) => {
      const matched = byIso.get(item.iso) || synthesizeCountryMetrics(item.iso, item.rawName, item.centroid);
      const val = getAdjustedValue(matched, activeLayer, dekadIdx);
      const cls = classifyMetric(activeLayer, val);
      const path = geomToSvgPath(item.cleanGeom);
      return { matched, val, cls, path };
    });
  }, [cleanedWorldFeatures, regions, activeLayer, dekadIdx, getAdjustedValue, classifyMetric, synthesizeCountryMetrics]);

  const oceanBg = theme === "dark" ? "#0b192c" : "#cfe8f7";
  const borderCol = theme === "dark" ? "rgba(148,163,184,0.35)" : "rgba(30,41,59,0.42)";

  return (
    <div
      onWheel={(e) => {
        e.preventDefault();
        setZoom((z) => Math.max(1, Math.min(6, z + (e.deltaY < 0 ? 0.25 : -0.25))));
      }}
      onPointerDown={(e) => {
        setDragStart({ x: e.clientX, y: e.clientY, px: pan.x, py: pan.y });
      }}
      onPointerMove={(e) => {
        if (dragStart) {
          setPan({
            x: dragStart.px + (e.clientX - dragStart.x),
            y: dragStart.py + (e.clientY - dragStart.y),
          });
        }
      }}
      onPointerUp={() => setDragStart(null)}
      onPointerLeave={() => {
        setDragStart(null);
        setHoverTip(null);
      }}
      style={{
        position: "absolute",
        inset: 0,
        background: oceanBg,
        overflow: "hidden",
        cursor: dragStart ? "grabbing" : "grab",
      }}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
        style={{
          width: "100%",
          height: "100%",
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "center center",
          transition: dragStart ? "none" : "transform 0.15s ease-out",
        }}
      >
        {countryItems.map(({ matched, val, cls, path }) => {
          const isSel = matched.id === selectedRegionId;
          return (
            <path
              key={matched.id}
              d={path}
              fill={cls.color}
              fillOpacity={isSel ? 0.72 : 0.42}
              stroke={isSel ? "#1d4ed8" : borderCol}
              strokeWidth={isSel ? 1.4 / zoom : 0.55 / zoom}
              style={{ cursor: "pointer" }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectCountry(matched);
              }}
              onMouseMove={(e) => {
                setHoverTip({
                  x: e.clientX,
                  y: e.clientY,
                  name: matched.name,
                  info: `${val}${activeLayer === "baseline_vci" ? "%" : ""} · ${cls.status}`,
                  color: cls.color,
                });
              }}
            />
          );
        })}

        {showWaterpoints &&
          waterpoints.map((wp) => (
            <circle
              key={wp.id}
              cx={projX(wp.coords[0])}
              cy={projY(wp.coords[1])}
              r={3.2 / zoom}
              fill={wp.status === "Non-Functional" ? "#dc2626" : wp.status === "Stressed" ? "#f59e0b" : "#06b6d4"}
              stroke="#ffffff"
              strokeWidth={0.9 / zoom}
            />
          ))}

        {showMarkets &&
          markets.map((m) => (
            <rect
              key={m.id}
              x={projX(m.coords[0]) - 2.6 / zoom}
              y={projY(m.coords[1]) - 2.6 / zoom}
              width={5.2 / zoom}
              height={5.2 / zoom}
              fill="#eab308"
              stroke="#ffffff"
              strokeWidth={0.8 / zoom}
            />
          ))}
      </svg>

      {hoverTip && (
        <div
          style={{
            position: "fixed",
            left: Math.min(hoverTip.x + 12, window.innerWidth - 210),
            top: Math.max(hoverTip.y - 12, 60),
            pointerEvents: "none",
            background: "var(--bg-elevated)",
            border: `1.5px solid ${hoverTip.color}`,
            borderRadius: 8,
            padding: "5px 9px",
            fontSize: 11.5,
            zIndex: 45,
            boxShadow: "var(--shadow-md)",
          }}
        >
          <div style={{ fontWeight: 700 }}>{hoverTip.name}</div>
          <div className="mono" style={{ fontSize: 10.5, color: hoverTip.color, fontWeight: 600 }}>
            {hoverTip.info}
          </div>
        </div>
      )}
    </div>
  );
};
