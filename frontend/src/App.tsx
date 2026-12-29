import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { feature as topojsonFeature } from "topojson-client";
import worldAtlas from "world-atlas/countries-50m.json";
import {
  Bot,
  Calendar,
  Camera,
  Check,
  CloudRain,
  Columns,
  Droplets,
  Flame,
  Globe,
  Grid,
  HelpCircle,
  Layers,
  MapPin,
  Menu,
  Moon,
  Pause,
  Play,
  Radio,
  Ruler,
  Search,
  Share2,
  Sparkles,
  Sprout,
  Sun,
  X,
} from "lucide-react";
import type {
  BasemapStyle,
  FeedbackItem,
  LayerKey,
  Market,
  PillarId,
  RegionDetailResponse,
  RegionProperties,
  RegionsSummary,
  Waterpoint,
} from "./types";
import { TimeSeriesChart } from "./components/TimeSeriesChart";
import { GridCompareModal, HelpModal, SeasonalCalendarModal, SplitSwipeModal } from "./components/Modals";
import { AssistantDrawer } from "./components/AssistantDrawer";
import { CustomSelect } from "./components/CustomSelect";
import { LandingPage } from "./components/LandingPage";
import { FallbackMap2D } from "./components/FallbackMap2D";

const API_BASE =
  import.meta.env.VITE_API_BASE ??
  (typeof window !== "undefined" && (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost")
    ? `${window.location.protocol}//${window.location.hostname}:8010`
    : "");

const BASEMAP_TILES: Record<BasemapStyle, { label: string; url: string }> = {
  osm: { label: "English Map", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}" },
  satellite: { label: "Satellite", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" },
  light: { label: "Terrain / Topo", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}" },
  dark: { label: "Dark Slate", url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}" },
};

const PILLARS: Array<{
  id: PillarId;
  label: string;
  accent: string;
  defaultLayer: LayerKey;
  icon: React.FC<{ size?: number; color?: string }>;
}> = [
  { id: "drought", label: "Drought", accent: "#f59e0b", defaultLayer: "baseline_cdi", icon: Flame },
  { id: "pasture", label: "Pasture", accent: "#10b981", defaultLayer: "baseline_vci", icon: Sprout },
  { id: "water", label: "Water", accent: "#06b6d4", defaultLayer: "baseline_mndwi", icon: Droplets },
  { id: "livestock", label: "Livestock", accent: "#eab308", defaultLayer: "livestock_risk", icon: MapPin },
  { id: "rainfall", label: "Rainfall", accent: "#3b82f6", defaultLayer: "baseline_spi3", icon: CloudRain },
];

const LAYER_META: Record<LayerKey, { title: string; subtitle: string; legend: Array<{ label: string; color: string }> }> = {
  baseline_cdi: {
    title: "Combined Drought Index (CDI)",
    subtitle: "Precipitation + Soil Moisture + EVI/VCI",
    legend: [
      { label: "Extreme (<0.4)", color: "#dc2626" },
      { label: "Severe (0.4–0.6)", color: "#ea580c" },
      { label: "Moderate (0.6–0.8)", color: "#f59e0b" },
      { label: "Mild (0.8–1.0)", color: "#eab308" },
      { label: "Normal (≥1.0)", color: "#10b981" },
    ],
  },
  baseline_vci: {
    title: "Pasture & Vegetation (VCI %)",
    subtitle: "Sentinel-2 + EVI bare-soil corrected",
    legend: [
      { label: "Critical (<25%)", color: "#dc2626" },
      { label: "Stressed (25–35%)", color: "#ea580c" },
      { label: "Watch (35–50%)", color: "#f59e0b" },
      { label: "Healthy (≥50%)", color: "#10b981" },
    ],
  },
  baseline_mndwi: {
    title: "Surface Water Index (MNDWI)",
    subtitle: "Reservoirs, Rivers & JRC GSW",
    legend: [
      { label: "Severe Deficit (<-0.3)", color: "#dc2626" },
      { label: "Dry (-0.3 to -0.15)", color: "#f59e0b" },
      { label: "Moderate (-0.15 to 0)", color: "#10b981" },
      { label: "Surface Water (≥0)", color: "#0284c7" },
    ],
  },
  livestock_risk: {
    title: "Livestock Stress Risk (0–100)",
    subtitle: "THI Heat + Forage Deficit + Market ToT",
    legend: [
      { label: "Critical (≥70)", color: "#dc2626" },
      { label: "High (50–69)", color: "#ea580c" },
      { label: "Moderate (30–49)", color: "#f59e0b" },
      { label: "Low (<30)", color: "#10b981" },
    ],
  },
  baseline_spi3: {
    title: "3-Month Rainfall Anomaly (SPI-3)",
    subtitle: "CHIRPS 0.05° + Open-Meteo",
    legend: [
      { label: "Ext. Dry (≤-1.5)", color: "#dc2626" },
      { label: "Mod. Dry (-1.5 to -0.8)", color: "#f59e0b" },
      { label: "Normal (-0.8 to 0.5)", color: "#10b981" },
      { label: "Wet (>0.5)", color: "#0284c7" },
    ],
  },
};

const LAYER_SHORT: Record<LayerKey, string> = {
  baseline_cdi: "CDI",
  baseline_vci: "VCI",
  baseline_mndwi: "MNDWI",
  livestock_risk: "Livestock Risk",
  baseline_spi3: "SPI-3",
};

const TIMELINE_DEKADS = [
  "Oct-D1", "Oct-D2", "Oct-D3",
  "Nov-D1", "Nov-D2", "Nov-D3",
  "Dec-D1", "Dec-D2", "Dec-D3 (Now)",
  "Jan-D1 (Fcst)", "Feb-D1 (Fcst)", "Mar-D1 (Fcst)",
];

const DEKAD_OFFSETS = [0.11, 0.09, 0.07, 0.06, 0.04, 0.02, 0.01, 0.005, 0, -0.03, -0.05, -0.07];

interface Admin1StateItem {
  uid: string;
  code: string;
  name: string;
  admin: string;
  lat: number;
  lon: number;
  props: RegionProperties;
}

/** Unwraps antimeridian-crossing rings so Russia & Fiji render intact without cross-map wrap lines. */
function unwrapRing(ring: number[][]): number[][] {
  if (ring.length === 0) return ring;
  const out: number[][] = [[ring[0][0], ring[0][1]]];
  for (let i = 1; i < ring.length; i++) {
    let lon = ring[i][0];
    const prev = out[i - 1][0];
    while (lon - prev > 180) lon -= 360;
    while (lon - prev < -180) lon += 360;
    out.push([lon, ring[i][1]]);
  }
  return out;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function cleanAntimeridianGeometry(geometry: any): any {
  if (!geometry) return geometry;
  if (geometry.type === "Polygon") {
    return { ...geometry, coordinates: geometry.coordinates.map((r: number[][]) => unwrapRing(r)) };
  }
  if (geometry.type === "MultiPolygon") {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map((poly: number[][][]) => poly.map((r: number[][]) => unwrapRing(r))),
    };
  }
  return geometry;
}

function computeCentroid(geometry: { type: string; coordinates: unknown }): [number, number] {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const coords = geometry.type === "Polygon" ? (geometry.coordinates as any)[0] : (geometry.coordinates as any)[0][0];
    if (!Array.isArray(coords) || coords.length === 0) return [20, 15];
    let sx = 0;
    let sy = 0;
    for (const pt of coords) {
      sx += pt[0];
      sy += pt[1];
    }
    const avgLon = sx / coords.length;
    const normLon = ((avgLon + 540) % 360) - 180;
    return [Number(normLon.toFixed(2)), Number((sy / coords.length).toFixed(2))];
  } catch {
    return [20, 15];
  }
}

function computeLivestockRisk(cdi: number, vci: number): number {
  const cdiScore = Math.max(0, Math.min(1, (1.15 - cdi) / 0.85));
  const vciScore = Math.max(0, Math.min(1, (65 - vci) / 50));
  return Math.round((cdiScore * 0.6 + vciScore * 0.4) * 95);
}

function synthesizeCountryMetrics(iso: string, name: string, centroid: [number, number]): RegionProperties {
  const absLat = Math.abs(centroid[1]);
  const hash = iso.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 100;
  const jitter = ((hash - 50) / 50) * 0.14;
  // Arid subtropical belt (Sahara, Arabia, etc.) -> drier CDI & negative MNDWI
  const isAridBelt = absLat >= 14 && absLat <= 33;
  const base = isAridBelt ? 0.52 : absLat < 14 || absLat > 45 ? 0.88 : 0.74;
  const cdi = Number(Math.max(0.24, Math.min(1.25, base + jitter)).toFixed(2));
  const vci = Number(Math.max(15, Math.min(85, cdi * 62.0)).toFixed(1));
  const mndwi = isAridBelt
    ? Number(Math.max(-0.42, Math.min(-0.18, -0.32 + jitter * 0.5)).toFixed(2))
    : Number(((cdi - 0.78) * 0.5).toFixed(2));
  return {
    id: `iso_${iso}`,
    iso_num: iso,
    name,
    capital: "National Center",
    zone: "Global Monitored Territory",
    basin: "National Watersheds",
    livelihood: "Mixed Agriculture & Pastoral Systems",
    centroid,
    population: 12000000,
    livestock_units: { camels: 0, goats: 1800000, sheep: 2400000, cattle: 3100000 },
    total_livestock: 7300000,
    cropland_pct: 18.0,
    rangeland_pct: 34.0,
    baseline_cdi: cdi,
    baseline_spi3: Number(((cdi - 0.75) * 2.2).toFixed(2)),
    baseline_vci: vci,
    baseline_evi: Number((cdi * 0.34).toFixed(2)),
    baseline_mndwi: mndwi,
    baseline_sma: Number(((cdi - 0.75) * 1.9).toFixed(2)),
    livestock_risk: computeLivestockRisk(cdi, vci),
    recovery_status: cdi < 0.4 ? "Extreme" : cdi < 0.6 ? "Severe" : cdi < 0.8 ? "Moderate" : cdi < 1.0 ? "Mild" : "Normal",
    persistence_months: cdi < 0.6 ? 3 : 0,
    cdi_class: cdi < 0.4 ? "Extreme" : cdi < 0.6 ? "Severe" : cdi < 0.8 ? "Moderate" : cdi < 1.0 ? "Mild" : "Normal",
  };
}

function synthesizeStateMetrics(
  parent: RegionProperties,
  stateName: string,
  lat: number,
  lon: number
): RegionProperties {
  const hash = stateName.split("").reduce((acc, ch, idx) => acc + ch.charCodeAt(0) * (idx + 1), 0) % 100;
  const delta = ((hash - 48) / 50) * 0.16;
  const cdi = Number(Math.max(0.20, Math.min(1.30, parent.baseline_cdi + delta)).toFixed(2));
  const vci = Number(Math.max(12.0, Math.min(88.0, cdi * 62.0)).toFixed(1));
  return {
    ...parent,
    id: `${parent.id}__${stateName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
    name: stateName,
    capital: `${stateName} (${parent.name})`,
    centroid: [lon || parent.centroid[0], lat || parent.centroid[1]],
    baseline_cdi: cdi,
    baseline_spi3: Number((parent.baseline_spi3 + delta * 2.1).toFixed(2)),
    baseline_vci: vci,
    baseline_mndwi: Number(Math.max(-0.45, Math.min(0.35, parent.baseline_mndwi + delta * 0.45)).toFixed(2)),
    baseline_sma: Number((parent.baseline_sma + delta * 1.8).toFixed(2)),
    livestock_risk: computeLivestockRisk(cdi, vci),
    recovery_status: cdi < 0.4 ? "Extreme" : cdi < 0.6 ? "Severe" : cdi < 0.8 ? "Moderate" : cdi < 1.0 ? "Mild" : "Normal",
    cdi_class: cdi < 0.4 ? "Extreme" : cdi < 0.6 ? "Severe" : cdi < 0.8 ? "Moderate" : cdi < 1.0 ? "Mild" : "Normal",
  };
}

function getAdjustedValue(props: RegionProperties, layer: LayerKey, dekadIdx: number): number {
  const shift = DEKAD_OFFSETS[dekadIdx] ?? 0;
  if (layer === "livestock_risk") {
    const base = props.livestock_risk ?? computeLivestockRisk(props.baseline_cdi, props.baseline_vci);
    return Math.round(Math.max(5, Math.min(98, base - shift * 65)));
  }
  const raw = props[layer];
  if (layer === "baseline_cdi") return Number(Math.max(0.15, Math.min(1.35, raw + shift)).toFixed(2));
  if (layer === "baseline_vci") return Number(Math.max(12, Math.min(88, raw + shift * 85)).toFixed(1));
  if (layer === "baseline_spi3") return Number(Math.max(-2.5, Math.min(2.0, raw + shift * 4)).toFixed(2));
  return Number(Math.max(-0.5, Math.min(0.4, raw + shift * 0.8)).toFixed(2));
}

/** Single Source of Truth for Color + Status Classification across Map, Tooltip, Legend, Explorer & Detail Panel */
function classifyMetric(layer: LayerKey, v: number): { color: string; status: string } {
  if (layer === "baseline_cdi") {
    if (v < 0.4) return { color: "#dc2626", status: "Extreme" };
    if (v < 0.6) return { color: "#ea580c", status: "Severe" };
    if (v < 0.8) return { color: "#f59e0b", status: "Moderate" };
    if (v < 1.0) return { color: "#eab308", status: "Mild" };
    return { color: "#10b981", status: "Normal" };
  }
  if (layer === "baseline_vci") {
    if (v < 25) return { color: "#dc2626", status: "Critical" };
    if (v < 35) return { color: "#ea580c", status: "Stressed" };
    if (v < 50) return { color: "#f59e0b", status: "Watch" };
    return { color: "#10b981", status: "Healthy" };
  }
  if (layer === "baseline_mndwi") {
    if (v < -0.3) return { color: "#dc2626", status: "Severe Deficit" };
    if (v < -0.15) return { color: "#f59e0b", status: "Dry" };
    if (v < 0) return { color: "#10b981", status: "Moderate" };
    return { color: "#0284c7", status: "Surface Water" };
  }
  if (layer === "livestock_risk") {
    if (v >= 70) return { color: "#dc2626", status: "Critical Risk" };
    if (v >= 50) return { color: "#ea580c", status: "High Risk" };
    if (v >= 30) return { color: "#f59e0b", status: "Moderate Risk" };
    return { color: "#10b981", status: "Low Risk" };
  }
  // baseline_spi3
  if (v <= -1.5) return { color: "#dc2626", status: "Ext. Dry" };
  if (v <= -0.8) return { color: "#f59e0b", status: "Mod. Dry" };
  if (v <= 0.5) return { color: "#10b981", status: "Normal" };
  return { color: "#0284c7", status: "Wet" };
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export default function App() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef<boolean>(false);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const chipsRef = useRef<HTMLDivElement | null>(null);

  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [basemap, setBasemap] = useState<BasemapStyle>("osm");
  const [pillar, setPillar] = useState<PillarId>(() => {
    const p = new URLSearchParams(window.location.search).get("pillar") as PillarId | null;
    return p && PILLARS.some((x) => x.id === p) ? p : "drought";
  });
  const [activeLayer, setActiveLayer] = useState<LayerKey>(() => {
    const l = new URLSearchParams(window.location.search).get("layer") as LayerKey | null;
    return l && LAYER_META[l] ? l : "baseline_cdi";
  });
  const activeLayerRef = useRef<LayerKey>(activeLayer);
  useEffect(() => {
    activeLayerRef.current = activeLayer;
  }, [activeLayer]);
  const [layerOpacity, setLayerOpacity] = useState<number>(0.32);
  const [showWaterpoints, setShowWaterpoints] = useState<boolean>(true);
  const [showMarkets, setShowMarkets] = useState<boolean>(true);
  const [showStates, setShowStates] = useState<boolean>(true);
  const [layersPopoverOpen, setLayersPopoverOpen] = useState<boolean>(false);

  const [showLanding, setShowLanding] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return !(params.has("pillar") || params.has("layer") || params.has("region") || params.has("view"));
  });
  const [panelOpen, setPanelOpen] = useState<boolean>(() => {
    return new URLSearchParams(window.location.search).has("region");
  });
  const [clusterFilter, setClusterFilter] = useState<string>("All");
  const [severityFilter, setSeverityFilter] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchFocused, setSearchFocused] = useState<boolean>(false);

  const [regions, setRegions] = useState<RegionProperties[]>([]);
  const [summary, setSummary] = useState<RegionsSummary | null>(null);
  const [waterpoints, setWaterpoints] = useState<Waterpoint[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>([]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [admin1Raw, setAdmin1Raw] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [somaliaAdm0Raw, setSomaliaAdm0Raw] = useState<any>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(() => {
    return new URLSearchParams(window.location.search).get("region");
  });
  const [selectedCountryName, setSelectedCountryName] = useState<string | null>(null);
  const [selectedStateName, setSelectedStateName] = useState<string | null>(() => {
    return new URLSearchParams(window.location.search).get("state");
  });
  const [, setSelectedStateCdi] = useState<number | null>(null);
  const [selectedMeta, setSelectedMeta] = useState<{ name: string; centroid: [number, number] } | null>(null);
  const [regionDetail, setRegionDetail] = useState<RegionDetailResponse | null>(null);
  const [osmWaterpoints, setOsmWaterpoints] = useState<Array<{ id: string; name: string; type: string; status: string; source: string }>>([]);
  const [hdxDatasets, setHdxDatasets] = useState<Array<{ id: string; title: string; organization: string; last_modified: string; url: string }>>([]);
  const [liveObservedAt, setLiveObservedAt] = useState<string>("");
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailTab, setDetailTab] = useState<"overview" | "states" | "livestock" | "alerts">("overview");

  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; title: string; subtitle: string; color: string } | null>(null);
  const [dekadIdx, setDekadIdx] = useState<number>(() => {
    const d = new URLSearchParams(window.location.search).get("dekad");
    return d && !Number.isNaN(Number(d)) ? Number(d) : 8;
  });
  const [playing, setPlaying] = useState<boolean>(false);

  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const measureModeRef = useRef<boolean>(false);
  useEffect(() => {
    measureModeRef.current = measureMode;
  }, [measureMode]);
  const [measurePoints, setMeasurePoints] = useState<[number, number][]>([]);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const [showCalendar, setShowCalendar] = useState<boolean>(false);
  const [showGridCompare, setShowGridCompare] = useState<boolean>(false);
  const [showSplitSwipe, setShowSplitSwipe] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [showAssistant, setShowAssistant] = useState<boolean>(false);
  const [assistantAutoPrompt, setAssistantAutoPrompt] = useState<string | null>(null);

  const [fbReporter, setFbReporter] = useState("");
  const [fbCategory, setFbCategory] = useState("Waterpoint Status");
  const [fbMessage, setFbMessage] = useState("");

  const worldCountriesGeoJson = useMemo(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const topo = worldAtlas as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return topojsonFeature(topo, topo.objects.countries) as any;
  }, []);

  const showToastMsg = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  // Theme & URL Sync
  useEffect(() => {
    document.documentElement.className = theme;
  }, [theme]);

  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const hasMapParams = params.has("pillar") || params.has("layer") || params.has("region") || params.has("view");
      setShowLanding(!hasMapParams);
      const p = params.get("pillar") as PillarId | null;
      const l = params.get("layer") as LayerKey | null;
      const r = params.get("region");
      const st = params.get("state");
      const d = params.get("dekad");
      if (p && PILLARS.some((x) => x.id === p)) setPillar(p);
      if (l && LAYER_META[l]) setActiveLayer(l);
      if (d && !Number.isNaN(Number(d))) setDekadIdx(Number(d));
      if (r) {
        setSelectedRegionId(r);
        setPanelOpen(true);
      } else {
        setSelectedRegionId(null);
      }
      if (st) setSelectedStateName(st);
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  // Hydrate country name from deep-linked regionId once regions load
  useEffect(() => {
    if (selectedRegionId && !selectedCountryName && regions.length > 0) {
      const matched = regions.find((r) => r.id === selectedRegionId);
      if (matched) {
        setSelectedCountryName(matched.name);
        setSelectedMeta({ name: matched.name, centroid: matched.centroid });
      }
    }
  }, [selectedRegionId, selectedCountryName, regions]);

  useEffect(() => {
    if (showLanding) {
      if (window.location.search) {
        window.history.replaceState(null, "", window.location.pathname);
      }
      document.title = "HORIZON — Global Climate, Drought & Livestock Intelligence";
      return;
    }
    const params = new URLSearchParams();
    params.set("pillar", pillar);
    params.set("layer", activeLayer);
    params.set("dekad", String(dekadIdx));
    if (selectedRegionId) params.set("region", selectedRegionId);
    if (selectedStateName) params.set("state", selectedStateName);
    window.history.replaceState(null, "", `?${params.toString()}`);
    document.title = selectedStateName && selectedCountryName
      ? `${selectedStateName}, ${selectedCountryName} — HORIZON`
      : selectedCountryName
      ? `${selectedCountryName} — HORIZON`
      : "HORIZON — Global Climate, Drought & Livestock Intelligence";
  }, [showLanding, pillar, activeLayer, dekadIdx, selectedRegionId, selectedStateName, selectedCountryName]);

  useEffect(() => {
    Promise.all([
      fetch(`${API_BASE}/api/regions`).then((r) => r.json()),
      fetch(`${API_BASE}/api/waterpoints`).then((r) => r.json()),
      fetch(`${API_BASE}/api/markets`).then((r) => r.json()),
      fetch(`${API_BASE}/api/feedback`).then((r) => r.json()),
    ])
      .then(([regData, wpData, mktData, fbData]) => {
        const enriched = (regData.regions || []).map((r: RegionProperties) => ({
          ...r,
          livestock_risk: r.livestock_risk ?? computeLivestockRisk(r.baseline_cdi, r.baseline_vci),
        }));
        setRegions(enriched);
        setSummary(regData.summary || null);
        setLiveObservedAt(regData.observed_at_utc || "");
        setWaterpoints(wpData.waterpoints || []);
        setMarkets(mktData.markets || []);
        setFeedbackList(fbData.items || []);
      })
      .catch(() => showToastMsg("Backend API unavailable — ensure FastAPI is running on :8010"));

    fetch("/data/admin1_states.json")
      .then((r) => r.json())
      .then((data) => setAdmin1Raw(data))
      .catch(() => {});

    fetch("/data/somalia_adm0.json")
      .then((r) => r.json())
      .then((data) => setSomaliaAdm0Raw(data))
      .catch(() => {});
  }, [showToastMsg]);

  // Real-Time Country/State Telemetry + Background OSM Overpass & HDX Enrichment
  useEffect(() => {
    if (!selectedRegionId) {
      setRegionDetail(null);
      setOsmWaterpoints([]);
      setHdxDatasets([]);
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (selectedMeta) {
      params.set("name", selectedMeta.name);
      params.set("lat", String(selectedMeta.centroid[1]));
      params.set("lon", String(selectedMeta.centroid[0]));
    }
    if (selectedStateName) params.set("state_name", selectedStateName);

    fetch(`${API_BASE}/api/regions/${selectedRegionId}?${params.toString()}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((data: RegionDetailResponse) => {
        setRegionDetail(data);
        setDetailLoading(false);
        if (!selectedCountryName && data?.region?.name) {
          setSelectedCountryName(data.region.name);
        }
        const [lon, lat] = data.region.centroid;
        const enrichParams = new URLSearchParams({
          name: data.region.name,
          lat: String(lat),
          lon: String(lon),
        });
        fetch(`${API_BASE}/api/regions/${selectedRegionId}/enrich?${enrichParams.toString()}`, { signal: controller.signal })
          .then((r) => r.json())
          .then((enr) => {
            setOsmWaterpoints(enr.osm_waterpoints || []);
            setHdxDatasets(enr.hdx_datasets || []);
          })
          .catch(() => {});
      })
      .catch((err) => {
        if (err?.name !== "AbortError") showToastMsg("Could not load live telemetry");
        setDetailLoading(false);
      });

    return () => controller.abort();
  }, [selectedRegionId, selectedMeta, selectedStateName, selectedCountryName, showToastMsg]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setDekadIdx((prev) => (prev + 1) % TIMELINE_DEKADS.length);
    }, 1100);
    return () => clearInterval(timer);
  }, [playing]);

  // Initialize MapLibre only after leaving Landing Page, with WebGL safety guard
  useEffect(() => {
    if (showLanding || !mapContainerRef.current || mapRef.current) return;

    try {
      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        attributionControl: false,
        renderWorldCopies: false,
        canvasContextAttributes: { preserveDrawingBuffer: true },
        style: {
          version: 8,
          sources: {
            basemap: {
              type: "raster",
              tiles: [BASEMAP_TILES[basemap].url],
              tileSize: 256,
              attribution: "© Esri",
            },
          },
          layers: [{ id: "basemap-layer", type: "raster", source: "basemap" }],
        },
        center: [15, 18],
        zoom: 1.55,
        minZoom: 1.2,
        maxZoom: 13,
      });

      map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "bottom-right");
      map.on("load", () => {
        mapLoadedRef.current = true;
      });
      mapRef.current = map;
    } catch {
      setWebglUnavailable(true);
    }

    return () => {
      mapLoadedRef.current = false;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [showLanding]);

  // Cleanly swap Basemap layer below choropleth layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || showLanding) return;
    const swapTiles = () => {
      if (map.getLayer("basemap-layer")) map.removeLayer("basemap-layer");
      if (map.getSource("basemap")) map.removeSource("basemap");
      map.addSource("basemap", {
        type: "raster",
        tiles: [BASEMAP_TILES[basemap].url],
        tileSize: 256,
      });
      const beforeId = map.getLayer("regions-fill") ? "regions-fill" : undefined;
      map.addLayer({ id: "basemap-layer", type: "raster", source: "basemap" }, beforeId);
    };
    if (mapLoadedRef.current || map.isStyleLoaded()) {
      swapTiles();
    } else {
      map.once("load", swapTiles);
    }
  }, [basemap]);

  // Resize map cleanly when transitioning from Landing Page
  useEffect(() => {
    if (!showLanding && mapRef.current) {
      requestAnimationFrame(() => mapRef.current?.resize());
    }
  }, [showLanding]);

  // Pre-clean all 177+ world country geometries ONCE (Somaliland removed, unified Somalia ADM0, Russia unwrapped)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cleanedWorldFeatures = useMemo<Array<{ rawName: string; iso: string; cleanGeom: any; centroid: [number, number] }>>(() => {
    if (!worldCountriesGeoJson?.features) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return worldCountriesGeoJson.features
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((f: any) => String(f.id) !== "010" && String(f.properties?.name || "").toLowerCase() !== "somaliland")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((f: any) => {
        const rawName = String(f.properties?.name || "Region");
        const iso = String(f.id).padStart(3, "0");
        const isSomalia = iso === "706" && somaliaAdm0Raw?.features?.[0]?.geometry;
        const cleanGeom = isSomalia
          ? somaliaAdm0Raw.features[0].geometry
          : cleanAntimeridianGeometry(f.geometry);
        const centroid = iso === "706" ? ([45.8, 5.5] as [number, number]) : computeCentroid(cleanGeom);
        return { rawName, iso, cleanGeom, centroid };
      });
  }, [worldCountriesGeoJson, somaliaAdm0Raw]);

  // All 177+ Countries GeoJSON (Somaliland removed; unified Somalia ADM0 used; Russia unwrapped)
  const allCountriesList = useMemo(() => {
    if (cleanedWorldFeatures.length === 0) return [];
    const byIso = new Map<string, RegionProperties>();
    regions.forEach((r) => byIso.set(String(r.iso_num), r));

    const seenIds = new Set<string>();
    const list: RegionProperties[] = [];
    for (const item of cleanedWorldFeatures) {
      const matched = byIso.get(item.iso) || synthesizeCountryMetrics(item.iso, item.rawName, item.centroid);
      if (!seenIds.has(matched.id)) {
        seenIds.add(matched.id);
        list.push(matched);
      }
    }
    return list;
  }, [cleanedWorldFeatures, regions]);

  const hoverRafRef = useRef<number | null>(null);
  const lastFlownRegionRef = useRef<string | null>(null);

  // Render Country Polygons
  useEffect(() => {
    const map = mapRef.current;
    if (!map || regions.length === 0 || cleanedWorldFeatures.length === 0) return;

    const byIso = new Map<string, RegionProperties>();
    regions.forEach((r) => byIso.set(String(r.iso_num), r));

    const mergedFeatures = cleanedWorldFeatures.map((item) => {
      const matched = byIso.get(item.iso) || synthesizeCountryMetrics(item.iso, item.rawName, item.centroid);
      const val = getAdjustedValue(matched, activeLayer, dekadIdx);
      const cls = classifyMetric(activeLayer, val);
      return {
        type: "Feature" as const,
        id: matched.id,
        geometry: item.cleanGeom,
        properties: {
          region_id: matched.id,
          name: matched.name,
          centroid_lon: matched.centroid[0],
          centroid_lat: matched.centroid[1],
          layer: activeLayer,
          val,
          status: cls.status,
          fillColor: cls.color,
          isSelected: matched.id === selectedRegionId,
        },
      };
    });

    const geojson = { type: "FeatureCollection" as const, features: mergedFeatures };

    const addOrUpdate = () => {
      const existing = map.getSource("regions-src") as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(geojson);
      } else {
        map.addSource("regions-src", { type: "geojson", data: geojson });
        map.addLayer({
          id: "regions-fill",
          type: "fill",
          source: "regions-src",
          paint: {
            "fill-color": ["get", "fillColor"],
            "fill-opacity": selectedRegionId
              ? ["case", ["get", "isSelected"], 0.14, 0.08]
              : layerOpacity,
          },
        });
        map.addLayer({
          id: "regions-line",
          type: "line",
          source: "regions-src",
          paint: {
            "line-color": ["case", ["get", "isSelected"], "#1d4ed8", "rgba(30, 41, 59, 0.55)"],
            "line-width": ["case", ["get", "isSelected"], 2.4, 0.9],
          },
        });

        map.on("click", "regions-fill", (e: maplibregl.MapLayerMouseEvent) => {
          if (measureModeRef.current) return;
          const props = e.features?.[0]?.properties;
          if (props?.region_id) {
            setShowAssistant(false);
            setSelectedStateName(null);
            setSelectedStateCdi(null);
            setSelectedCountryName(String(props.name));
            setSelectedMeta({
              name: String(props.name),
              centroid: [Number(props.centroid_lon), Number(props.centroid_lat)],
            });
            setSelectedRegionId(String(props.region_id));
            setPanelOpen(true);
          }
        });

        map.on("mousemove", "regions-fill", (e: maplibregl.MapLayerMouseEvent) => {
          if (map.isMoving() || e.originalEvent.buttons !== 0) return;
          const props = e.features?.[0]?.properties;
          if (!props) return;
          const lyr = (props.layer as LayerKey) || activeLayerRef.current;
          map.getCanvas().style.cursor = measureModeRef.current ? "crosshair" : "pointer";
          const nextHover = {
            x: e.point.x,
            y: e.point.y,
            title: String(props.name),
            subtitle: `${LAYER_SHORT[lyr]}: ${props.val}${lyr === "baseline_vci" ? "%" : ""} · ${props.status}`,
            color: String(props.fillColor),
          };
          if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
          hoverRafRef.current = requestAnimationFrame(() => setHoverInfo(nextHover));
        });
        map.on("mouseleave", "regions-fill", () => {
          if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
          map.getCanvas().style.cursor = "";
          setHoverInfo(null);
        });
      }
      if (map.getLayer("regions-fill")) {
        map.setPaintProperty(
          "regions-fill",
          "fill-opacity",
          selectedRegionId ? ["case", ["get", "isSelected"], 0.14, 0.08] : layerOpacity
        );
      }
    };

    if (mapLoadedRef.current || map.isStyleLoaded()) {
      addOrUpdate();
    } else {
      map.once("load", addOrUpdate);
    }
  }, [regions, cleanedWorldFeatures, activeLayer, dekadIdx, selectedRegionId, showLanding]);

  // Lightweight paint & visibility sync (no GeoJSON rebuild on slider drag or toggle)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.getLayer("regions-fill")) {
      map.setPaintProperty(
        "regions-fill",
        "fill-opacity",
        selectedRegionId ? ["case", ["get", "isSelected"], 0.14, 0.08] : layerOpacity
      );
    }
    if (map.getLayer("admin1-fill")) {
      map.setLayoutProperty("admin1-fill", "visibility", showStates ? "visible" : "none");
      map.setLayoutProperty("admin1-line", "visibility", showStates ? "visible" : "none");
      map.setPaintProperty(
        "admin1-fill",
        "fill-opacity",
        ["case", ["get", "inSelectedCountry"], Math.min(0.5, layerOpacity + 0.18), 0]
      );
    }
  }, [layerOpacity, showStates, selectedRegionId]);

  // Admin-1 States for selected Country (sorted alphabetically + unique keys)
  const activeCountryStates = useMemo<Admin1StateItem[]>(() => {
    if (!admin1Raw?.features || !selectedCountryName) return [];
    const parent =
      regions.find((r) => r.id === selectedRegionId || r.name.toLowerCase() === selectedCountryName.toLowerCase()) ||
      synthesizeCountryMetrics(
        selectedRegionId || "000",
        selectedCountryName,
        selectedMeta?.centroid || [20, 15]
      );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return admin1Raw.features
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((f: any) => String(f.properties?.admin || "").toLowerCase() === selectedCountryName.toLowerCase())
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((f: any, idx: number) => {
        const sName = String(f.properties.name);
        const lat = Number(f.properties.lat || parent.centroid[1]);
        const lon = Number(f.properties.lon || parent.centroid[0]);
        return {
          uid: String(f.properties.uid || `${selectedCountryName}_${sName}_${idx}`),
          code: String(f.properties.code || sName),
          name: sName,
          admin: selectedCountryName,
          lat,
          lon,
          props: synthesizeStateMetrics(parent, sName, lat, lon),
        };
      })
      .sort((a: Admin1StateItem, b: Admin1StateItem) => a.name.localeCompare(b.name));
  }, [admin1Raw, selectedCountryName, selectedRegionId, selectedMeta, regions]);

  // Render Admin-1 States Layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !admin1Raw?.features) return;

    const stateMap = new Map<string, Admin1StateItem>();
    activeCountryStates.forEach((s) => stateMap.set(s.name, s));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stateFeatures = admin1Raw.features.map((f: any) => {
      const sName = String(f.properties?.name || "");
      const adm = String(f.properties?.admin || "");
      const inSelectedCountry = Boolean(selectedCountryName && adm.toLowerCase() === selectedCountryName.toLowerCase());
      const stItem = inSelectedCountry ? stateMap.get(sName) : undefined;
      const val = stItem ? getAdjustedValue(stItem.props, activeLayer, dekadIdx) : 0;
      const cls = stItem ? classifyMetric(activeLayer, val) : { color: "transparent", status: "" };
      return {
        type: "Feature" as const,
        geometry: f.geometry,
        properties: {
          name: sName,
          admin: adm,
          lat: Number(f.properties?.lat || 0),
          lon: Number(f.properties?.lon || 0),
          inSelectedCountry,
          isSelectedState: Boolean(inSelectedCountry && selectedStateName === sName),
          layer: activeLayer,
          val,
          cdi: stItem ? stItem.props.baseline_cdi : 0.7,
          status: cls.status,
          fillColor: cls.color,
        },
      };
    });

    const stateGeojson = { type: "FeatureCollection" as const, features: stateFeatures };

    const updateStates = () => {
      const existing = map.getSource("admin1-src") as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(stateGeojson);
      } else {
        map.addSource("admin1-src", { type: "geojson", data: stateGeojson });
        map.addLayer({
          id: "admin1-fill",
          type: "fill",
          source: "admin1-src",
          layout: { visibility: showStates ? "visible" : "none" },
          paint: {
            "fill-color": ["get", "fillColor"],
            "fill-opacity": ["case", ["get", "inSelectedCountry"], Math.min(0.5, layerOpacity + 0.18), 0],
          },
        });
        map.addLayer({
          id: "admin1-line",
          type: "line",
          source: "admin1-src",
          layout: { visibility: showStates ? "visible" : "none" },
          paint: {
            "line-color": [
              "case",
              ["get", "isSelectedState"],
              "#1d4ed8",
              ["get", "inSelectedCountry"],
              "rgba(15, 23, 42, 0.75)",
              "rgba(100, 116, 139, 0.30)",
            ],
            "line-width": ["case", ["get", "isSelectedState"], 2.6, ["get", "inSelectedCountry"], 1.1, 0.55],
            "line-dasharray": [2, 2],
          },
        });

        map.on("click", "admin1-fill", (e: maplibregl.MapLayerMouseEvent) => {
          if (measureModeRef.current) return;
          const props = e.features?.[0]?.properties;
          if (props?.inSelectedCountry) {
            setSelectedStateName(String(props.name));
            setSelectedStateCdi(Number(props.cdi));
            setSelectedMeta({
              name: String(props.admin),
              centroid: [Number(props.lon), Number(props.lat)],
            });
            setPanelOpen(true);
          }
        });

        map.on("mousemove", "admin1-fill", (e: maplibregl.MapLayerMouseEvent) => {
          if (map.isMoving() || e.originalEvent.buttons !== 0) return;
          const props = e.features?.[0]?.properties;
          if (!props) return;
          if (props.inSelectedCountry) {
            const lyr = (props.layer as LayerKey) || activeLayerRef.current;
            map.getCanvas().style.cursor = measureModeRef.current ? "crosshair" : "pointer";
            const nextHover = {
              x: e.point.x,
              y: e.point.y,
              title: `${props.name}, ${props.admin}`,
              subtitle: `${LAYER_SHORT[lyr]}: ${props.val}${lyr === "baseline_vci" ? "%" : ""} · ${props.status}`,
              color: String(props.fillColor),
            };
            if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
            hoverRafRef.current = requestAnimationFrame(() => setHoverInfo(nextHover));
          }
        });
        map.on("mouseleave", "admin1-fill", () => {
          if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
          map.getCanvas().style.cursor = "";
          setHoverInfo(null);
        });
      }
    };

    if (mapLoadedRef.current || map.isStyleLoaded()) {
      updateStates();
    } else {
      map.once("load", updateStates);
    }
  }, [admin1Raw, activeCountryStates, selectedCountryName, selectedStateName, activeLayer, dekadIdx, showLanding]);

  // Measure Distance: real GeoJSON points + dashed line on map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const onMapClick = (e: maplibregl.MapMouseEvent) => {
      if (!measureMode) return;
      setMeasurePoints((prev) => (prev.length >= 2 ? [[e.lngLat.lng, e.lngLat.lat]] : [...prev, [e.lngLat.lng, e.lngLat.lat]]));
    };
    map.on("click", onMapClick);
    return () => {
      map.off("click", onMapClick);
    };
  }, [measureMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const ptsFeatures = measurePoints.map((pt, i) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: pt },
      properties: { idx: i },
    }));
    const lineFeatures =
      measurePoints.length === 2
        ? [{ type: "Feature" as const, geometry: { type: "LineString" as const, coordinates: measurePoints }, properties: {} }]
        : [];
    const data = { type: "FeatureCollection" as const, features: [...lineFeatures, ...ptsFeatures] };

    const updateMeasure = () => {
      const existing = map.getSource("measure-src") as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data);
      } else {
        map.addSource("measure-src", { type: "geojson", data });
        map.addLayer({
          id: "measure-line",
          type: "line",
          source: "measure-src",
          filter: ["==", "$type", "LineString"],
          paint: { "line-color": "#0284c7", "line-width": 2.5, "line-dasharray": [3, 2] },
        });
        map.addLayer({
          id: "measure-pts",
          type: "circle",
          source: "measure-src",
          filter: ["==", "$type", "Point"],
          paint: { "circle-radius": 5, "circle-color": "#0284c7", "circle-stroke-width": 2, "circle-stroke-color": "#fff" },
        });
      }
    };
    if (mapLoadedRef.current || map.isStyleLoaded()) {
      updateMeasure();
      if (map.getLayer("measure-line")) map.moveLayer("measure-line");
      if (map.getLayer("measure-pts")) map.moveLayer("measure-pts");
    }
  }, [measurePoints]);

  useEffect(() => {
    if (chipsRef.current) chipsRef.current.scrollLeft = 0;
  }, [selectedCountryName]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedRegionId) {
      lastFlownRegionRef.current = null;
      return;
    }
    if (lastFlownRegionRef.current === selectedRegionId) return;
    lastFlownRegionRef.current = selectedRegionId;
    const reg = regions.find((r) => r.id === selectedRegionId);
    if (reg) {
      map.flyTo({ center: reg.centroid, zoom: 4.5, duration: 800 });
    } else if (selectedMeta) {
      map.flyTo({ center: selectedMeta.centroid, zoom: 4.5, duration: 800 });
    }
  }, [selectedRegionId, regions, selectedMeta]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (showWaterpoints) {
      waterpoints.forEach((wp) => {
        const el = document.createElement("button");
        el.title = `${wp.name} (${wp.status} — $${wp.water_price_usd_200l}/200L)`;
        el.style.width = "11px";
        el.style.height = "11px";
        el.style.borderRadius = "99px";
        el.style.border = "2px solid #fff";
        el.style.boxShadow = "0 1px 4px rgba(0,0,0,0.4)";
        el.style.background =
          wp.status === "Operational" ? "#06b6d4" : wp.status === "Stressed" ? "#f59e0b" : "#ef4444";
        el.onclick = (ev) => {
          ev.stopPropagation();
          setShowAssistant(false);
          setSelectedRegionId(wp.region_id);
          setPanelOpen(true);
          setDetailTab("livestock");
        };
        markersRef.current.push(new maplibregl.Marker({ element: el }).setLngLat(wp.coords).addTo(map));
      });
    }

    if (showMarkets) {
      markets.forEach((mkt) => {
        const el = document.createElement("button");
        el.title = `${mkt.name} (Goat $${mkt.goat_price_usd} | ${mkt.alert})`;
        el.style.width = "10px";
        el.style.height = "10px";
        el.style.borderRadius = "2px";
        el.style.transform = "rotate(45deg)";
        el.style.border = "1.5px solid #fff";
        el.style.boxShadow = "0 1px 4px rgba(0,0,0,0.4)";
        el.style.background = mkt.alert.includes("Distress") ? "#ef4444" : "#eab308";
        el.onclick = (ev) => {
          ev.stopPropagation();
          setShowAssistant(false);
          setSelectedRegionId(mkt.region_id);
          setPanelOpen(true);
          setDetailTab("livestock");
        };
        markersRef.current.push(new maplibregl.Marker({ element: el }).setLngLat(mkt.coords).addTo(map));
      });
    }
  }, [waterpoints, markets, showWaterpoints, showMarkets]);

  // Search indexes ALL 177+ countries AND all Admin-1 states
  const searchMatches = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return [];
    const countryMatches = allCountriesList
      .filter((r) => r.name.toLowerCase().includes(q) || r.capital.toLowerCase().includes(q))
      .slice(0, 5)
      .map((r) => ({ type: "country" as const, label: r.name, sub: `${r.capital} · ${r.zone}`, country: r }));

    const stateMatches = (admin1Raw?.features || [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((f: any) => String(f.properties?.name || "").toLowerCase().includes(q))
      .slice(0, 5)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((f: any) => ({
        type: "state" as const,
        label: String(f.properties.name),
        sub: String(f.properties.admin),
        lat: Number(f.properties.lat || 0),
        lon: Number(f.properties.lon || 0),
      }));

    return [...countryMatches, ...stateMatches].slice(0, 8);
  }, [searchQuery, allCountriesList, admin1Raw]);

  // Explorer dynamically filtered by Severity + Cluster + Search and sorted by Active Pillar
  const filteredRegions = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = regions.filter((r) => {
      const matchesCluster =
        clusterFilter === "All" || r.zone.toLowerCase().includes(clusterFilter.toLowerCase());
      const val = getAdjustedValue(r, activeLayer, dekadIdx);
      const cls = classifyMetric(activeLayer, val).status.toLowerCase();
      const matchesSeverity =
        severityFilter === "All" ||
        (severityFilter === "High" && (cls.includes("extreme") || cls.includes("severe") || cls.includes("critical") || cls.includes("high") || cls.includes("ext."))) ||
        (severityFilter === "Watch" && (cls.includes("moderate") || cls.includes("watch") || cls.includes("dry") || cls.includes("stressed"))) ||
        (severityFilter === "Normal" && (cls.includes("normal") || cls.includes("mild") || cls.includes("healthy") || cls.includes("low") || cls.includes("wet") || cls.includes("surface")));
      const matchesQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.capital.toLowerCase().includes(q) ||
        r.zone.toLowerCase().includes(q);
      return matchesCluster && matchesSeverity && matchesQuery;
    });
    return [...list].sort((a, b) => {
      const va = getAdjustedValue(a, activeLayer, dekadIdx);
      const vb = getAdjustedValue(b, activeLayer, dekadIdx);
      return activeLayer === "livestock_risk" ? vb - va : va - vb;
    });
  }, [regions, searchQuery, clusterFilter, severityFilter, activeLayer, dekadIdx]);

  const activePillarObj = PILLARS.find((p) => p.id === pillar)!;
  const activeLayerMeta = LAYER_META[activeLayer];

  const handlePillarSwitch = (p: typeof PILLARS[number]) => {
    setPillar(p.id);
    setActiveLayer(p.defaultLayer);
  };

  const handleClearSelection = () => {
    setSelectedRegionId(null);
    setSelectedCountryName(null);
    setSelectedStateName(null);
    setSelectedStateCdi(null);
    setSelectedMeta(null);
    setPanelOpen(false);
  };

  const handleResetWorldView = () => {
    setSelectedRegionId(null);
    setSelectedCountryName(null);
    setSelectedStateName(null);
    setSelectedStateCdi(null);
    setSelectedMeta(null);
    setSearchQuery("");
    mapRef.current?.flyTo({ center: [15, 18], zoom: 1.55, duration: 750 });
  };

  const handleCleanPngExport = () => {
    const map = mapRef.current;
    if (!map) return;
    const dataUrl = map.getCanvas().toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `horizon_${activeLayer}_${selectedRegionId || "world"}.png`;
    a.click();
    showToastMsg("Exported clean map PNG");
  };

  const handleShareUrl = () => {
    navigator.clipboard?.writeText(window.location.href);
    showToastMsg("Shareable view URL copied");
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRegionId || !fbMessage.trim()) return;
    try {
      const res = await fetch(`${API_BASE}/api/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          region_id: selectedRegionId,
          reporter: fbReporter || "Field Enumerator",
          category: fbCategory,
          message: fbMessage,
        }),
      });
      const data = await res.json();
      if (data.entry) {
        setFeedbackList((prev) => [data.entry, ...prev]);
        setFbMessage("");
        showToastMsg("Ground validation recorded");
      }
    } catch {
      showToastMsg("Failed to submit feedback");
    }
  };

  const measuredKm =
    measurePoints.length === 2 ? haversineKm(measurePoints[0], measurePoints[1]).toFixed(1) : null;

  // Dynamic timeline-synced KPIs for the open Detail Panel
  const livePanelCdi = regionDetail ? getAdjustedValue(regionDetail.region, "baseline_cdi", dekadIdx) : 0;
  const livePanelVci = regionDetail ? getAdjustedValue(regionDetail.region, "baseline_vci", dekadIdx) : 0;
  const livePanelCls = classifyMetric("baseline_cdi", livePanelCdi);
  const countryFeedback = feedbackList.filter((fb) => !selectedRegionId || fb.region_id === selectedRegionId);

  return (
    <div style={{ width: "100vw", height: "100dvh", position: "relative", overflow: "hidden" }}>
      {showLanding && (
        <LandingPage
          onEnter={() => {
            const params = new URLSearchParams();
            params.set("pillar", pillar);
            params.set("layer", activeLayer);
            params.set("dekad", String(dekadIdx));
            window.history.pushState({ view: "map" }, "", `?${params.toString()}`);
            setShowLanding(false);
          }}
        />
      )}
      <div ref={mapContainerRef} style={{ width: "100%", height: "100%" }} />
      {webglUnavailable && !showLanding && (
        <FallbackMap2D
          cleanedWorldFeatures={cleanedWorldFeatures}
          regions={regions}
          activeLayer={activeLayer}
          dekadIdx={dekadIdx}
          selectedRegionId={selectedRegionId}
          theme={theme}
          showWaterpoints={showWaterpoints}
          showMarkets={showMarkets}
          waterpoints={waterpoints}
          markets={markets}
          getAdjustedValue={getAdjustedValue}
          classifyMetric={classifyMetric}
          synthesizeCountryMetrics={synthesizeCountryMetrics}
          onSelectCountry={(reg) => {
            setShowAssistant(false);
            setSelectedStateName(null);
            setSelectedStateCdi(null);
            setSelectedCountryName(reg.name);
            setSelectedMeta({ name: reg.name, centroid: reg.centroid });
            setSelectedRegionId(reg.id);
            setPanelOpen(true);
          }}
        />
      )}

      {/* Top-Left Google Maps Search Bar */}
      <div className="dews-search-dock">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-strong)",
            borderRadius: 24,
            padding: "6px 12px",
            boxShadow: "var(--shadow-md)",
          }}
        >
          <button
            onClick={() => setPanelOpen(!panelOpen)}
            aria-label="Toggle Menu"
            title="Browse Countries & Telemetry"
            style={{ padding: 4, borderRadius: 99, display: "grid", placeItems: "center" }}
          >
            <Menu size={18} />
          </button>
          <input
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search any country, state, or region..."
            style={{ flex: 1, fontSize: 13, border: "none", outline: "none", background: "transparent" }}
          />
          {searchQuery ? (
            <button onClick={() => setSearchQuery("")} aria-label="Clear search" style={{ padding: 4 }}>
              <X size={15} />
            </button>
          ) : (
            <Search size={16} color="var(--text-muted)" />
          )}
        </div>

        {/* Autocomplete Dropdown (with Empty State) */}
        {searchFocused && searchQuery.trim().length > 0 && (
          <div
            style={{
              marginTop: 6,
              background: "var(--bg-elevated)",
              border: "1px solid var(--border-strong)",
              borderRadius: 12,
              boxShadow: "var(--shadow-lg)",
              overflow: "hidden",
              zIndex: 50,
              position: "relative",
            }}
          >
            {searchMatches.length === 0 ? (
              <div style={{ padding: "11px 14px", fontSize: 12, color: "var(--text-muted)" }}>
                No matching countries or states found
              </div>
            ) : (
              searchMatches.map((m, idx) => (
                <button
                  key={idx}
                  onMouseDown={() => {
                    if (m.type === "country") {
                      setSelectedStateName(null);
                      setSelectedStateCdi(null);
                      setSelectedCountryName(m.country.name);
                      setSelectedMeta({ name: m.country.name, centroid: m.country.centroid });
                      setSelectedRegionId(m.country.id);
                      setPanelOpen(true);
                      setSearchQuery("");
                    } else {
                      const parent = allCountriesList.find((c) => c.name.toLowerCase() === m.sub.toLowerCase());
                      setSelectedCountryName(m.sub);
                      setSelectedStateName(m.label);
                      setSelectedStateCdi(null);
                      setSelectedMeta({ name: m.sub, centroid: [m.lon, m.lat] });
                      setSelectedRegionId(parent ? parent.id : `state_${m.sub}`);
                      setPanelOpen(true);
                      mapRef.current?.flyTo({ center: [m.lon, m.lat], zoom: 5.8, duration: 700 });
                      setSearchQuery("");
                    }
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "9px 14px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    borderBottom: "1px solid var(--border-subtle)",
                    fontSize: 12.5,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{m.label}</span>
                  <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{m.sub}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Top-Center Single-Row Floating Category Pills */}
      <div className="dews-top-pills">
        {PILLARS.map((p) => {
          const Icon = p.icon;
          const active = pillar === p.id;
          return (
            <button
              key={p.id}
              onClick={() => handlePillarSwitch(p)}
              className="dews-pill"
              style={{
                padding: "5px 9px",
                fontSize: 11,
                background: active ? p.accent : "var(--bg-elevated)",
                color: active ? "#0b1118" : "var(--text-primary)",
                borderColor: active ? p.accent : "var(--border-subtle)",
              }}
            >
              <Icon size={12} color={active ? "#0b1118" : p.accent} />
              {p.label}
            </button>
          );
        })}

        <button
          onClick={() => setShowAssistant(!showAssistant)}
          className="dews-pill"
          style={{
            padding: "5px 9px",
            fontSize: 11,
            background: showAssistant ? "#8b5cf6" : "var(--bg-elevated)",
            color: showAssistant ? "#fff" : "var(--text-primary)",
            borderColor: showAssistant ? "#8b5cf6" : "var(--border-subtle)",
          }}
        >
          <Bot size={12} color={showAssistant ? "#fff" : "#8b5cf6"} /> AI Copilot
        </button>

        <button onClick={() => setShowGridCompare(true)} className="dews-pill" style={{ padding: "5px 9px", fontSize: 11 }}>
          <Grid size={12} color="#06b6d4" /> Compare
        </button>

        <button onClick={() => setShowCalendar(true)} className="dews-pill" style={{ padding: "5px 9px", fontSize: 11 }}>
          <Calendar size={12} color="#f59e0b" /> Seasons
        </button>
      </div>

      {/* Single Left Slide-Over Card */}
      {panelOpen && (
        <aside
          aria-label="Location Intelligence Panel"
          className="dews-left-drawer"
          style={{
            background: "var(--bg-surface)",
            backdropFilter: "blur(14px)",
            border: "1px solid var(--border-strong)",
            borderRadius: 14,
            boxShadow: "var(--shadow-lg)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <div style={{ padding: "11px 14px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              {selectedCountryName ? (
                <>
                  <button
                    onClick={() => {
                      setSelectedRegionId(null);
                      setSelectedCountryName(null);
                      setSelectedStateName(null);
                      setSelectedStateCdi(null);
                      setSelectedMeta(null);
                      mapRef.current?.flyTo({ center: [15, 18], zoom: 1.55, duration: 750 });
                    }}
                    style={{ fontSize: 11, color: "#0284c7", fontWeight: 600, marginBottom: 2 }}
                  >
                    ← All Countries
                  </button>
                  <div style={{ fontSize: 14.5, fontWeight: 700 }}>
                    {selectedStateName ? `${selectedStateName}, ${selectedCountryName}` : selectedCountryName}
                  </div>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>Global Climate Explorer</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
                    {liveObservedAt ? `LIVE ${liveObservedAt} · ` : ""}{summary ? `${summary.extreme + summary.severe} High-Stress` : ""}
                  </div>
                </>
              )}
            </div>
            <button onClick={handleClearSelection} aria-label="Close panel" className="dews-icon-btn" style={{ width: 28, height: 28 }}>
              <X size={14} />
            </button>
          </div>

          {selectedRegionId ? (
            <>
              {activeCountryStates.length > 0 && (
                <div ref={chipsRef} style={{ padding: "8px 12px", borderBottom: "1px solid var(--border-subtle)", display: "flex", gap: 5, overflowX: "auto", flexShrink: 0 }}>
                  {activeCountryStates.map((st) => {
                    const active = selectedStateName === st.name;
                    const val = getAdjustedValue(st.props, activeLayer, dekadIdx);
                    const cls = classifyMetric(activeLayer, val);
                    return (
                      <button
                        key={st.uid}
                        onClick={() => {
                          setSelectedStateName(st.name);
                          setSelectedStateCdi(st.props.baseline_cdi);
                          setSelectedMeta({ name: st.admin, centroid: [st.lon, st.lat] });
                          setDetailTab("overview");
                          mapRef.current?.flyTo({ center: [st.lon, st.lat], zoom: 5.8, duration: 650 });
                        }}
                        style={{
                          whiteSpace: "nowrap",
                          fontSize: 10.5,
                          padding: "4px 9px",
                          borderRadius: 99,
                          background: active ? cls.color : "var(--bg-elevated)",
                          color: active ? "#fff" : "var(--text-primary)",
                          border: `1px solid ${cls.color}`,
                          fontWeight: 600,
                        }}
                      >
                        {st.name}
                      </button>
                    );
                  })}
                </div>
              )}

              <div style={{ display: "flex", borderBottom: "1px solid var(--border-subtle)", flexShrink: 0 }}>
                {(
                  [
                    ["overview", "Forecast"],
                    ["states", `States (${activeCountryStates.length})`],
                    ["livestock", "Livestock"],
                    ["alerts", "Alerts"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setDetailTab(id)}
                    style={{
                      flex: 1,
                      padding: "9px 4px",
                      fontSize: 11,
                      fontWeight: 600,
                      borderBottom: detailTab === id ? `2px solid ${activePillarObj.accent}` : "2px solid transparent",
                      color: detailTab === id ? "var(--text-primary)" : "var(--text-muted)",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                {detailLoading && <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Fetching live Open-Meteo &amp; telemetry...</div>}

                {!detailLoading && regionDetail && detailTab === "overview" && (
                  <>
                    <button
                      onClick={() => {
                        const loc = selectedStateName ? `${selectedStateName}, ${regionDetail.region.name}` : regionDetail.region.name;
                        setAssistantAutoPrompt(`Explain the current drought, pasture, water, and livestock situation in ${loc} and what actions should be taken.`);
                        setShowAssistant(true);
                      }}
                      className="dews-btn-primary"
                      style={{ width: "100%", background: "#8b5cf6", padding: "8px 12px", fontSize: 11.5 }}
                    >
                      <Sparkles size={14} /> Explain {selectedStateName || regionDetail.region.name} with AI
                    </button>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                      <div className="dews-card" style={{ padding: 8 }}>
                        <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>CDI ({livePanelCls.status})</div>
                        <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: livePanelCls.color }}>
                          {livePanelCdi.toFixed(2)}
                        </div>
                      </div>
                      <div className="dews-card" style={{ padding: 8 }}>
                        <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>Pasture VCI</div>
                        <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "#10b981" }}>
                          {livePanelVci}%
                        </div>
                      </div>
                      <div className="dews-card" style={{ padding: 8 }}>
                        <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>7d Rain Fcst</div>
                        <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "#06b6d4" }}>
                          {regionDetail.live_weather.rain_7d_mm}mm
                        </div>
                      </div>
                    </div>

                    <TimeSeriesChart
                      regionName={selectedStateName || regionDetail.region.name}
                      activeDekadLabel={TIMELINE_DEKADS[dekadIdx]}
                      history={regionDetail.series.history}
                      forecast={regionDetail.series.forecast_90d}
                    />

                    <div className="dews-card" style={{ fontSize: 11 }}>
                      <div style={{ fontWeight: 600, marginBottom: 4 }}>Exposure &amp; Agricultural System</div>
                      <div style={{ color: "var(--text-secondary)", marginBottom: 6 }}>{regionDetail.region.livelihood}</div>
                      <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>
                        Weather source: {regionDetail.live_weather.source}
                      </div>
                    </div>
                  </>
                )}

                {!detailLoading && regionDetail && detailTab === "states" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 2 }}>
                      Compare States / Regions in {selectedCountryName} ({activeCountryStates.length})
                    </div>
                    {activeCountryStates.length === 0 ? (
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>No Admin-1 subdivisions mapped for this territory.</div>
                    ) : (
                      activeCountryStates.map((st) => {
                        const val = getAdjustedValue(st.props, activeLayer, dekadIdx);
                        const cls = classifyMetric(activeLayer, val);
                        const active = selectedStateName === st.name;
                        return (
                          <button
                            key={st.uid}
                            onClick={() => {
                              setSelectedStateName(st.name);
                              setSelectedStateCdi(st.props.baseline_cdi);
                              setSelectedMeta({ name: st.admin, centroid: [st.lon, st.lat] });
                              setDetailTab("overview");
                              mapRef.current?.flyTo({ center: [st.lon, st.lat], zoom: 5.8, duration: 650 });
                            }}
                            className="dews-card"
                            style={{
                              width: "100%",
                              textAlign: "left",
                              padding: "8px 10px",
                              borderColor: active ? activePillarObj.accent : "var(--border-subtle)",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <div>
                              <div style={{ fontSize: 12, fontWeight: 600 }}>{st.name}</div>
                              <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
                                CDI {st.props.baseline_cdi.toFixed(2)} · VCI {st.props.baseline_vci.toFixed(1)}% · {cls.status}
                              </div>
                            </div>
                            <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: cls.color }}>
                              {activeLayer === "baseline_cdi" || activeLayer === "baseline_spi3" || activeLayer === "baseline_mndwi" ? val.toFixed(2) : val}{activeLayer === "baseline_vci" ? "%" : ""}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {!detailLoading && regionDetail && detailTab === "livestock" && (
                  <>
                    <div className="dews-card">
                      <div style={{ fontSize: 11.5, fontWeight: 600, marginBottom: 6 }}>Livestock Heat Stress (THI) &amp; Disease</div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                        <span>Current THI:</span>
                        <span className="mono" style={{ fontWeight: 700, color: regionDetail.livestock_health.thi.thi >= 84 ? "#ef4444" : "#f59e0b" }}>
                          {regionDetail.livestock_health.thi.thi} ({regionDetail.livestock_health.thi.level})
                        </span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                        <span>RVF Vector Risk:</span>
                        <span className="mono" style={{ fontWeight: 600, color: "#10b981" }}>
                          {regionDetail.livestock_health.rvf_risk.risk}
                        </span>
                      </div>
                    </div>

                    <div className="dews-card">
                      <div style={{ fontSize: 11.5, fontWeight: 600, marginBottom: 6 }}>
                        Live OpenStreetMap Waterpoints ({osmWaterpoints.length + regionDetail.waterpoints.length})
                      </div>
                      {osmWaterpoints.length === 0 && regionDetail.waterpoints.length === 0 ? (
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Querying OpenStreetMap Overpass API...</div>
                      ) : (
                        <>
                          {regionDetail.waterpoints.map((w) => (
                            <div key={w.id} style={{ padding: "5px 0", borderTop: "1px solid var(--border-subtle)", fontSize: 11 }}>
                              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                                <span>{w.name}</span>
                                <span style={{ color: w.status === "Operational" ? "#10b981" : "#ef4444" }}>{w.status}</span>
                              </div>
                              <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
                                {w.type} · ${w.water_price_usd_200l.toFixed(2)}/200L · MNDWI {w.mndwi_trend}
                              </div>
                            </div>
                          ))}
                          {osmWaterpoints.map((ow) => (
                            <div key={ow.id} style={{ padding: "5px 0", borderTop: "1px solid var(--border-subtle)", fontSize: 11 }}>
                              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                                <span>{ow.name}</span>
                                <span style={{ color: "#06b6d4", fontSize: 10 }}>{ow.type}</span>
                              </div>
                              <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>{ow.source}</div>
                            </div>
                          ))}
                        </>
                      )}
                    </div>

                    <div className="dews-card">
                      <div style={{ fontSize: 11.5, fontWeight: 600, marginBottom: 6 }}>
                        {selectedStateName ? "Nearest National Markets" : "Livestock & Grain Markets"} ({regionDetail.markets.length})
                      </div>
                      {regionDetail.markets.length === 0 ? (
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>No primary exchange hub mapped here.</div>
                      ) : (
                        regionDetail.markets.map((m) => (
                          <div key={m.id} style={{ fontSize: 11 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                              <span>{m.name}</span>
                              <span style={{ color: m.alert.includes("Distress") ? "#ef4444" : "#10b981" }}>{m.alert}</span>
                            </div>
                            <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
                              Goat: ${m.goat_price_usd} · Cattle: ${m.cattle_price_usd} · ToT: {m.tot_ratio}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}

                {!detailLoading && regionDetail && detailTab === "alerts" && (
                  <>
                    <div className="dews-card" style={{ borderColor: "rgba(139,92,246,0.4)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 600, color: "#8b5cf6", marginBottom: 6 }}>
                        <Radio size={14} /> CAP v1.2 Early Action &amp; SMS
                      </div>
                      <div className="mono" style={{ fontSize: 10.5, padding: 7, borderRadius: 6, background: "var(--bg-canvas)", marginBottom: 6 }}>
                        {regionDetail.cap_alert.info.sms_en_160}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                        {regionDetail.cap_alert.info.radio_script_en}
                      </div>
                    </div>

                    {hdxDatasets.length > 0 && (
                      <div className="dews-card">
                        <div style={{ fontSize: 11.5, fontWeight: 600, marginBottom: 6 }}>
                          Live HDX Humanitarian Datasets ({hdxDatasets.length})
                        </div>
                        {hdxDatasets.slice(0, 3).map((ds) => (
                          <a
                            key={ds.id}
                            href={ds.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{ display: "block", padding: "5px 0", borderTop: "1px solid var(--border-subtle)", fontSize: 11, color: "var(--accent-primary)", textDecoration: "none" }}
                          >
                            <div style={{ fontWeight: 600 }}>{ds.title}</div>
                            <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>{ds.organization} · Updated {ds.last_modified}</div>
                          </a>
                        ))}
                      </div>
                    )}

                    <form onSubmit={handleSubmitFeedback} className="dews-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 600 }}>Submit Field Validation</div>
                      <input
                        value={fbReporter}
                        onChange={(e) => setFbReporter(e.target.value)}
                        placeholder="Reporter / Organization"
                        className="dews-input"
                      />
                      <CustomSelect
                        compact
                        ariaLabel="Validation category"
                        value={fbCategory}
                        onChange={setFbCategory}
                        options={[
                          { value: "Waterpoint Status", label: "Waterpoint Status" },
                          { value: "Pasture Condition", label: "Pasture Condition" },
                          { value: "Livestock Disease / Market", label: "Livestock Disease / Market" },
                        ]}
                      />
                      <textarea
                        rows={2}
                        value={fbMessage}
                        onChange={(e) => setFbMessage(e.target.value)}
                        placeholder="Report local water/pasture condition..."
                        className="dews-input"
                      />
                      <button type="submit" className="dews-btn-primary" style={{ background: activePillarObj.accent, color: "#0b1118" }}>
                        Submit Ground Report
                      </button>
                    </form>

                    {countryFeedback.length === 0 ? (
                      <div style={{ fontSize: 11, color: "var(--text-muted)", padding: "4px 2px" }}>
                        No ground reports submitted for {regionDetail.region.name} yet.
                      </div>
                    ) : (
                      countryFeedback.slice(0, 3).map((fb) => (
                        <div key={fb.id} className="dews-card" style={{ padding: 8, fontSize: 10.5 }}>
                          <div style={{ fontWeight: 600 }}>{fb.reporter} · <span style={{ color: "#06b6d4" }}>{fb.category}</span></div>
                          <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>{fb.message}</div>
                        </div>
                      ))
                    )}
                  </>
                )}
              </div>
            </>
          ) : (
            <div style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              {/* Clear Unified Filter Bar */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                <CustomSelect
                  compact
                  ariaLabel="Severity filter"
                  value={severityFilter}
                  onChange={setSeverityFilter}
                  options={[
                    { value: "All", label: "Severity: All" },
                    { value: "High", label: "Extreme / High Risk" },
                    { value: "Watch", label: "Watch / Moderate" },
                    { value: "Normal", label: "Normal / Healthy" },
                  ]}
                />
                <CustomSelect
                  compact
                  ariaLabel="Regional cluster filter"
                  value={clusterFilter}
                  onChange={setClusterFilter}
                  options={[
                    { value: "All", label: `Cluster: All (${regions.length})` },
                    { value: "East Africa", label: "East Africa & Horn" },
                    { value: "West Africa", label: "West Africa (Sahel)" },
                    { value: "North Africa", label: "North Africa" },
                    { value: "Southern Africa", label: "Southern Africa" },
                    { value: "Middle East", label: "Middle East" },
                    { value: "Asia", label: "Asia" },
                    { value: "America", label: "Americas" },
                    { value: "Europe", label: "Europe" },
                    { value: "Oceania", label: "Oceania" },
                  ]}
                />
              </div>

              {(severityFilter !== "All" || clusterFilter !== "All") && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center" }}>
                  {severityFilter !== "All" && (
                    <button
                      onClick={() => setSeverityFilter("All")}
                      className="dews-btn-secondary"
                      style={{ padding: "2px 7px", fontSize: 10, borderRadius: 99 }}
                    >
                      ✕ {severityFilter}
                    </button>
                  )}
                  {clusterFilter !== "All" && (
                    <button
                      onClick={() => setClusterFilter("All")}
                      className="dews-btn-secondary"
                      style={{ padding: "2px 7px", fontSize: 10, borderRadius: 99 }}
                    >
                      ✕ {clusterFilter}
                    </button>
                  )}
                  <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: "auto" }}>
                    {filteredRegions.length} matching
                  </span>
                </div>
              )}

              {filteredRegions.map((p) => {
                const val = getAdjustedValue(p, activeLayer, dekadIdx);
                const cls = classifyMetric(activeLayer, val);
                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      setSelectedStateName(null);
                      setSelectedStateCdi(null);
                      setSelectedCountryName(p.name);
                      setSelectedMeta({ name: p.name, centroid: p.centroid });
                      setSelectedRegionId(p.id);
                    }}
                    className="dews-card"
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "8px 10px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{p.zone} · {cls.status}</div>
                    </div>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: cls.color }}>
                      {val}{activeLayer === "baseline_vci" ? "%" : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      )}

      {/* Bottom-Left Persistent Compact Legend + Layers Button */}
      <div className="dews-legend-dock">
        {layersPopoverOpen && (
          <div
            style={{
              width: 284,
              background: "var(--bg-elevated)",
              border: "1px solid var(--border-strong)",
              borderRadius: 12,
              padding: 12,
              boxShadow: "var(--shadow-lg)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>Map Type &amp; Overlays</span>
              <button onClick={() => setLayersPopoverOpen(false)} aria-label="Close layers" className="dews-icon-btn" style={{ width: 24, height: 24 }}>
                <X size={13} />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 10 }}>
              {(Object.entries(BASEMAP_TILES) as Array<[BasemapStyle, { label: string; url: string }]>).map(([k, v]) => (
                <button
                  key={k}
                  onClick={() => setBasemap(k)}
                  className="dews-btn-secondary"
                  style={{
                    background: basemap === k ? "#0284c7" : "var(--bg-canvas)",
                    color: basemap === k ? "#fff" : "var(--text-primary)",
                  }}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 10.5, color: "var(--text-secondary)" }}>Tint</span>
              <input
                type="range"
                min={0.1}
                max={0.75}
                step={0.05}
                value={layerOpacity}
                onChange={(e) => setLayerOpacity(Number(e.target.value))}
                className="dews-slider"
                style={{ flex: 1 }}
              />
              <span className="mono" style={{ fontSize: 10.5 }}>{Math.round(layerOpacity * 100)}%</span>
            </div>

            <div style={{ display: "flex", gap: 5 }}>
              <button
                aria-pressed={showStates}
                onClick={() => setShowStates(!showStates)}
                className="dews-btn-secondary"
                style={{
                  flex: 1,
                  background: showStates ? "rgba(139,92,246,0.18)" : "var(--bg-canvas)",
                  borderColor: showStates ? "#8b5cf6" : "var(--border-subtle)",
                }}
              >
                States
              </button>
              <button
                aria-pressed={showWaterpoints}
                onClick={() => setShowWaterpoints(!showWaterpoints)}
                className="dews-btn-secondary"
                style={{
                  flex: 1,
                  background: showWaterpoints ? "rgba(6,182,212,0.18)" : "var(--bg-canvas)",
                  borderColor: showWaterpoints ? "#06b6d4" : "var(--border-subtle)",
                }}
              >
                Water
              </button>
              <button
                aria-pressed={showMarkets}
                onClick={() => setShowMarkets(!showMarkets)}
                className="dews-btn-secondary"
                style={{
                  flex: 1,
                  background: showMarkets ? "rgba(234,179,8,0.18)" : "var(--bg-canvas)",
                  borderColor: showMarkets ? "#eab308" : "var(--border-subtle)",
                }}
              >
                Markets
              </button>
            </div>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
          <button
            onClick={() => setLayersPopoverOpen(!layersPopoverOpen)}
            style={{
              width: 64,
              height: 64,
              borderRadius: 10,
              background: "var(--bg-elevated)",
              border: "2px solid var(--border-strong)",
              boxShadow: "var(--shadow-md)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 3,
              flexShrink: 0,
            }}
          >
            <Layers size={19} color="#0284c7" />
            <span style={{ fontSize: 10, fontWeight: 700 }}>Layers</span>
          </button>

          {/* Always-Visible Compact Map Legend */}
          <div
            className="dews-legend-card"
            style={{
              background: "var(--bg-surface)",
              backdropFilter: "blur(10px)",
              border: "1px solid var(--border-strong)",
              borderRadius: 10,
              padding: "7px 10px",
              boxShadow: "var(--shadow-sm)",
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 700, marginBottom: 4 }}>{activeLayerMeta.title}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {activeLayerMeta.legend.map((item) => (
                <div key={item.label} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 9.5, color: "var(--text-secondary)" }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: item.color }} />
                  {item.label}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom-Right-Center Compact Timeline Scrubber (Zero Legend Overlap) */}
      <div
        className="dews-timeline-bar"
        style={{
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-strong)",
          borderRadius: 99,
          padding: "6px 14px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          boxShadow: "var(--shadow-md)",
        }}
      >
        <button
          onClick={() => setPlaying(!playing)}
          aria-label={playing ? "Pause timeline" : "Play timeline"}
          style={{ width: 26, height: 26, borderRadius: 99, background: activePillarObj.accent, color: "#0b1118", display: "grid", placeItems: "center", flexShrink: 0 }}
        >
          {playing ? <Pause size={13} /> : <Play size={13} />}
        </button>
        <input
          type="range"
          min={0}
          max={TIMELINE_DEKADS.length - 1}
          value={dekadIdx}
          onChange={(e) => setDekadIdx(Number(e.target.value))}
          aria-label="Timeline dekad scrubber"
          className="dews-slider"
          style={{ flex: 1 }}
        />
        <span className="mono" style={{ fontSize: 11, fontWeight: 600, whiteSpace: "nowrap" }}>
          {TIMELINE_DEKADS[dekadIdx]}
        </span>
      </div>

      {/* Bottom-Right Quick Map Utilities */}
      <div className="dews-map-utils">
        <button onClick={handleResetWorldView} title="Reset World View" aria-label="Reset World View" className="dews-icon-btn">
          <Globe size={15} />
        </button>
        <button
          onClick={() => {
            setMeasureMode(!measureMode);
            setMeasurePoints([]);
          }}
          title={measuredKm ? `Measured: ${measuredKm} km` : "Measure Distance"}
          aria-label="Measure Distance"
          className="dews-icon-btn"
          style={{
            background: measureMode ? "#06b6d4" : "var(--bg-elevated)",
            color: measureMode ? "#fff" : "var(--text-primary)",
          }}
        >
          <Ruler size={15} />
        </button>
        <button onClick={() => setShowSplitSwipe(true)} title="Split-Screen Swipe" aria-label="Split-Screen Swipe" className="dews-icon-btn">
          <Columns size={15} />
        </button>
        <button onClick={handleCleanPngExport} title="Export PNG" aria-label="Export PNG" className="dews-icon-btn">
          <Camera size={15} />
        </button>
        <button onClick={handleShareUrl} title="Share Link" aria-label="Share Link" className="dews-icon-btn">
          <Share2 size={15} />
        </button>
        <button
          onClick={() => {
            const nextTheme = theme === "dark" ? "light" : "dark";
            setTheme(nextTheme);
            setBasemap(nextTheme === "dark" ? "dark" : "osm");
          }}
          title="Toggle Dark/Light Theme"
          aria-label="Toggle theme"
          className="dews-icon-btn"
        >
          {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button onClick={() => setShowHelp(true)} title="How AI Works & Methodology" aria-label="Methodology" className="dews-icon-btn">
          <HelpCircle size={15} />
        </button>
      </div>

      {/* Hover Tooltip */}
      {hoverInfo && (
        <div
          style={{
            position: "absolute",
            left: Math.min(hoverInfo.x + 14, window.innerWidth - 240),
            top: Math.max(hoverInfo.y - 14, 65),
            zIndex: 40,
            pointerEvents: "none",
            background: "var(--bg-elevated)",
            border: `1.5px solid ${hoverInfo.color}`,
            borderRadius: 8,
            padding: "6px 10px",
            boxShadow: "var(--shadow-md)",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700 }}>{hoverInfo.title}</div>
          <div className="mono" style={{ fontSize: 10.5, color: hoverInfo.color, fontWeight: 600 }}>
            {hoverInfo.subtitle}
          </div>
        </div>
      )}

      {/* Measured Distance Badge */}
      {measureMode && (
        <div
          style={{
            position: "absolute",
            top: 66,
            right: 14,
            zIndex: 35,
            background: "#0284c7",
            color: "#fff",
            fontWeight: 600,
            fontSize: 12,
            padding: "6px 12px",
            borderRadius: 99,
            display: "flex",
            alignItems: "center",
            gap: 8,
            boxShadow: "var(--shadow-md)",
          }}
        >
          <span>{measuredKm ? `Distance: ${measuredKm} km` : "Click 2 points on map to measure"}</span>
          <button
            onClick={() => {
              setMeasureMode(false);
              setMeasurePoints([]);
            }}
            aria-label="Clear measurement"
            style={{ fontSize: 11, textDecoration: "underline" }}
          >
            Done
          </button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          style={{
            position: "absolute",
            bottom: 66,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 45,
            background: "#10b981",
            color: "#0b1118",
            fontWeight: 600,
            fontSize: 12,
            padding: "6px 14px",
            borderRadius: 99,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Check size={14} /> {toast}
        </div>
      )}

      {/* AI Copilot Floating Dock */}
      {showAssistant && (
        <div className="dews-copilot-dock">
          <AssistantDrawer
            apiBase={API_BASE}
            activeRegionId={selectedRegionId}
            activeCountryName={selectedCountryName}
            activeStateName={selectedStateName}
            activeLat={selectedMeta?.centroid?.[1] ?? regionDetail?.region.centroid?.[1] ?? null}
            activeLon={selectedMeta?.centroid?.[0] ?? regionDetail?.region.centroid?.[0] ?? null}
            autoPrompt={assistantAutoPrompt}
            onAutoPromptConsumed={() => setAssistantAutoPrompt(null)}
            onClose={() => setShowAssistant(false)}
          />
        </div>
      )}

      {showCalendar && <SeasonalCalendarModal onClose={() => setShowCalendar(false)} />}
      {showGridCompare && <GridCompareModal regions={regions} onClose={() => setShowGridCompare(false)} />}
      {showSplitSwipe && <SplitSwipeModal regions={regions} onClose={() => setShowSplitSwipe(false)} />}
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}
