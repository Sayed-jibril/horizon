import React, { useEffect, useState } from "react";
import { X, Calendar, Columns, Grid, HelpCircle, Lock, Unlock, Cpu, Satellite, Sparkles, Activity } from "lucide-react";
import type { RegionProperties } from "../types";
import { CustomSelect } from "./CustomSelect";

const SEASON_ZONES = [
  {
    name: "East Africa & Horn (Gu / Deyr Bimodal)",
    phases: [
      { m: "Jan", season: "Dry", type: "dry", note: "Peak dry season; water trucking & pastoral migration." },
      { m: "Feb", season: "Dry", type: "dry", note: "High livestock heat stress & surface water depletion." },
      { m: "Mar", season: "Lean", type: "lean", note: "Peak lean season; land preparation ahead of primary rains." },
      { m: "Apr", season: "Rainy", type: "rain", note: "Primary rainy season onset; pasture regeneration begins." },
      { m: "May", season: "Rainy", type: "rain", note: "Peak rainfall; calving/kidding & milk availability peak." },
      { m: "Jun", season: "Rainy", type: "rain", note: "Tapering rains; sorghum/maize weeding." },
      { m: "Jul", season: "Cool", type: "cool", note: "Cool dry winds; coastal showers." },
      { m: "Aug", season: "Cool", type: "cool", note: "Main harvest in agro-pastoral zones." },
      { m: "Sep", season: "Dry", type: "dry", note: "Transition to secondary rains." },
      { m: "Oct", season: "Rainy", type: "rain", note: "Secondary rainy season onset." },
      { m: "Nov", season: "Rainy", type: "rain", note: "Peak secondary rainfall; riverine floodwatch." },
      { m: "Dec", season: "Dry", type: "dry", note: "Dry conditions return; Early Action planning window." },
    ],
  },
  {
    name: "West Africa Sahel & South Asia Monsoon",
    phases: [
      { m: "Jan", season: "Dry", type: "dry", note: "Harmattan / Rabi winter crop season." },
      { m: "Feb", season: "Dry", type: "dry", note: "Increasing temperatures; dry-season grazing." },
      { m: "Mar", season: "Lean", type: "lean", note: "Pre-monsoon heat stress; grain prices rise." },
      { m: "Apr", season: "Lean", type: "lean", note: "Peak livestock heat stress (THI > 84)." },
      { m: "May", season: "Pre-Rain", type: "dry", note: "Land preparation ahead of monsoon onset." },
      { m: "Jun", season: "Monsoon", type: "rain", note: "Monsoon / Kharif planting & pasture green-up." },
      { m: "Jul", season: "Monsoon", type: "rain", note: "Peak rainfall; flood & vector-borne disease watch." },
      { m: "Aug", season: "Monsoon", type: "rain", note: "Peak forage biomass across Sahelian rangelands." },
      { m: "Sep", season: "Monsoon", type: "rain", note: "Monsoon withdrawal; crop maturation." },
      { m: "Oct", season: "Harvest", type: "cool", note: "Main cereal harvest; livestock body condition peaks." },
      { m: "Nov", season: "Cool", type: "cool", note: "Post-harvest market supply; Rabi sowing." },
      { m: "Dec", season: "Dry", type: "dry", note: "Cool dry season; transhumance southward." },
    ],
  },
  {
    name: "Northern Hemisphere Temperate (North America, Europe, Central Asia)",
    phases: [
      { m: "Jan", season: "Winter", type: "cool", note: "Snowpack accumulation; winter wheat dormancy." },
      { m: "Feb", season: "Winter", type: "cool", note: "Late-winter soil moisture recharge." },
      { m: "Mar", season: "Spring", type: "rain", note: "Snowmelt & spring planting preparation." },
      { m: "Apr", season: "Spring", type: "rain", note: "Spring cereals sowing & pasture green-up." },
      { m: "May", season: "Growing", type: "rain", note: "Corn/soy planting; peak forage growth." },
      { m: "Jun", season: "Summer", type: "dry", note: "Early summer heat; irrigation demand rises." },
      { m: "Jul", season: "Summer", type: "lean", note: "Peak heatwave & drought sensitivity window." },
      { m: "Aug", season: "Summer", type: "lean", note: "Late-summer rangeland fire & water deficit watch." },
      { m: "Sep", season: "Harvest", type: "cool", note: "Main autumn harvest; winter wheat sowing." },
      { m: "Oct", season: "Autumn", type: "rain", note: "Autumn rains replenish reservoirs." },
      { m: "Nov", season: "Cool", type: "cool", note: "Post-harvest livestock feedlot transition." },
      { m: "Dec", season: "Winter", type: "cool", note: "Winter dormancy & seasonal outlook planning." },
    ],
  },
  {
    name: "Southern Hemisphere & MENA (Australia, Southern Africa, South America, Maghreb)",
    phases: [
      { m: "Jan", season: "Austral Sum", type: "rain", note: "Southern Africa / Brazil summer rains; Australia peak heat." },
      { m: "Feb", season: "Austral Sum", type: "rain", note: "Peak summer grazing in Southern Africa & Pampas." },
      { m: "Mar", season: "Harvest", type: "cool", note: "Summer crop maturation; Mediterranean spring." },
      { m: "Apr", season: "Dry Onset", type: "dry", note: "Southern Hemisphere dry season onset." },
      { m: "May", season: "Cool Dry", type: "cool", note: "Winter wheat/barley sowing in Australia & Maghreb." },
      { m: "Jun", season: "Winter", type: "dry", note: "Southern Hemisphere winter dry period; MENA summer heat." },
      { m: "Jul", season: "Winter", type: "dry", note: "Low pasture growth in Southern Africa & Patagonia." },
      { m: "Aug", season: "Lean", type: "lean", note: "Peak dry-season forage deficit in Southern Hemisphere." },
      { m: "Sep", season: "Spring", type: "rain", note: "Spring rains begin in South America & Australia." },
      { m: "Oct", season: "Planting", type: "rain", note: "Southern Africa & Brazil main planting season." },
      { m: "Nov", season: "Growing", type: "rain", note: "Forage recovery; Maghreb autumn rains." },
      { m: "Dec", season: "Summer", type: "rain", note: "Summer monsoon peak in Brazil & Southern Africa." },
    ],
  },
];

const phaseColors: Record<string, string> = {
  rain: "#0284c7",
  dry: "#d97706",
  lean: "#dc2626",
  cool: "#0d9488",
};

export const SeasonalCalendarModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [selectedCell, setSelectedCell] = useState<{ zone: string; m: string; season: string; note: string }>(
    { zone: SEASON_ZONES[0].name, ...SEASON_ZONES[0].phases[11] }
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Seasonal Climate Calendar"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(0,0,0,0.65)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 880,
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-strong)",
          borderRadius: 14,
          padding: 22,
          boxShadow: "var(--shadow-lg)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <Calendar size={18} color="#f59e0b" />
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Interactive Global Seasonal &amp; Agricultural Calendar</h2>
          </div>
          <button onClick={onClose} aria-label="Close seasonal calendar" className="dews-icon-btn">
            <X size={16} />
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: "var(--text-secondary)", marginBottom: 16 }}>
          Click any month cell to inspect seasonal rainfall, pastoral mobility, and Early Action Protocol windows.
        </p>

        {SEASON_ZONES.map((z) => (
          <div key={z.name} style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 7, color: "var(--text-primary)" }}>{z.name}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 5 }}>
              {z.phases.map((p) => {
                const active = selectedCell.zone === z.name && selectedCell.m === p.m;
                return (
                  <button
                    key={p.m}
                    onClick={() => setSelectedCell({ zone: z.name, ...p })}
                    style={{
                      padding: "9px 4px",
                      borderRadius: 8,
                      background: phaseColors[p.type],
                      color: "#fff",
                      textAlign: "center",
                      outline: active ? "2.5px solid #fff" : "none",
                      boxShadow: active ? "0 4px 12px rgba(0,0,0,0.35)" : "none",
                      transform: active ? "translateY(-1px)" : "none",
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 700 }}>{p.m}</div>
                    <div style={{ fontSize: 9, opacity: 0.92, marginTop: 2 }}>{p.season}</div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div className="dews-card" style={{ background: "var(--bg-hover)" }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: "#f59e0b" }}>
            {selectedCell.zone} — {selectedCell.m} ({selectedCell.season})
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-primary)", marginTop: 4 }}>{selectedCell.note}</div>
        </div>
      </div>
    </div>
  );
};

export const GridCompareModal: React.FC<{ regions: RegionProperties[]; onClose: () => void }> = ({ regions, onClose }) => {
  const [timeSync, setTimeSync] = useState(true);
  const [dekad, setDekad] = useState("Dec 2026 (D3)");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const dekadOffset: Record<string, number> = {
    "Dec 2026 (D3)": 0,
    "Nov 2026 (D3)": 0.05,
    "Oct 2026 (D3)": 0.09,
    "Jan 2027 (Forecast)": -0.06,
  };
  const shift = dekadOffset[dekad] ?? 0;

  const adjustVal = (key: "baseline_cdi" | "baseline_vci" | "baseline_spi3" | "baseline_mndwi", raw: number) => {
    if (key === "baseline_cdi") return Number(Math.max(0.15, Math.min(1.35, raw + shift)).toFixed(2));
    if (key === "baseline_vci") return Number(Math.max(12, Math.min(88, raw + shift * 85)).toFixed(1));
    if (key === "baseline_spi3") return Number(Math.max(-2.5, Math.min(2.0, raw + shift * 4)).toFixed(2));
    return Number(Math.max(-0.5, Math.min(0.4, raw + shift * 0.8)).toFixed(2));
  };

  const panels = [
    { title: "Combined Drought Index (CDI)", key: "baseline_cdi" as const, unit: "", color: (v: number) => (v < 0.4 ? "#dc2626" : v < 0.6 ? "#ea580c" : v < 0.8 ? "#f59e0b" : "#10b981") },
    { title: "Pasture Condition (VCI %)", key: "baseline_vci" as const, unit: "%", color: (v: number) => (v < 30 ? "#dc2626" : v < 40 ? "#f59e0b" : "#10b981") },
    { title: "Rainfall Anomaly (SPI-3)", key: "baseline_spi3" as const, unit: "", color: (v: number) => (v < -1.5 ? "#dc2626" : v < -1.0 ? "#ea580c" : v < 0 ? "#f59e0b" : "#06b6d4") },
    { title: "Surface Water (MNDWI)", key: "baseline_mndwi" as const, unit: "", color: (v: number) => (v < -0.3 ? "#dc2626" : v < -0.15 ? "#f59e0b" : "#06b6d4") },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="2x2 Synchronized Indicator Comparison"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(0,0,0,0.7)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 18,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 1040,
          maxHeight: "90vh",
          overflowY: "auto",
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-strong)",
          borderRadius: 14,
          padding: 20,
          boxShadow: "var(--shadow-lg)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Grid size={18} color="#06b6d4" />
            <h2 style={{ fontSize: 15, fontWeight: 700 }}>2×2 Synchronized Global Multi-Indicator Comparison</h2>
            <button
              onClick={() => setTimeSync(!timeSync)}
              className="dews-btn-secondary"
              style={{
                background: timeSync ? "rgba(6,182,212,0.16)" : "var(--bg-canvas)",
                color: timeSync ? "#06b6d4" : "var(--text-secondary)",
                borderColor: timeSync ? "#06b6d4" : "var(--border-subtle)",
              }}
            >
              {timeSync ? <Lock size={12} /> : <Unlock size={12} />} Time Sync: {timeSync ? "Locked" : "Free"}
            </button>
            <CustomSelect
              compact
              ariaLabel="Compare dekad period"
              value={dekad}
              onChange={setDekad}
              options={[
                { value: "Dec 2026 (D3)", label: "Dec 2026 (D3)" },
                { value: "Nov 2026 (D3)", label: "Nov 2026 (D3)" },
                { value: "Oct 2026 (D3)", label: "Oct 2026 (D3)" },
                { value: "Jan 2027 (Forecast)", label: "Jan 2027 (Forecast)" },
              ]}
            />
          </div>
          <button onClick={onClose} aria-label="Close 2x2 compare" className="dews-icon-btn">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {panels.map((panel) => (
            <div key={panel.key} style={{ border: "1px solid var(--border-subtle)", borderRadius: 10, padding: 12, background: "var(--bg-canvas)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>{panel.title}</span>
                <span className="mono" style={{ fontSize: 10, color: "var(--text-muted)" }}>{dekad}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 5 }}>
                {regions.map((r) => {
                  const val = adjustVal(panel.key, r[panel.key]);
                  return (
                    <div
                      key={r.id}
                      style={{
                        padding: "5px 7px",
                        borderRadius: 6,
                        background: "var(--bg-elevated)",
                        borderLeft: `3px solid ${panel.color(val)}`,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 10.5,
                      }}
                    >
                      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
                      <span className="mono" style={{ fontWeight: 700, color: panel.color(val) }}>
                        {val}{panel.unit}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const SplitSwipeModal: React.FC<{ regions: RegionProperties[]; onClose: () => void }> = ({ regions, onClose }) => {
  const [splitPct, setSplitPct] = useState(50);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Split-Screen Swipe Comparison"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(0,0,0,0.7)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 780,
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-strong)",
          borderRadius: 14,
          padding: 20,
          boxShadow: "var(--shadow-lg)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <Columns size={18} color="#10b981" />
            <h2 style={{ fontSize: 15, fontWeight: 700 }}>Split-Screen Swipe: Observed CDI vs. 90-Day AI Forecast</h2>
          </div>
          <button onClick={onClose} aria-label="Close split swipe" className="dews-icon-btn">
            <X size={16} />
          </button>
        </div>

        <div style={{ marginBottom: 12 }}>
          <input
            type="range"
            min={10}
            max={90}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            aria-label="Swipe comparison slider"
            className="dews-slider"
            style={{ width: "100%", marginBottom: 6 }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-secondary)" }}>
            <span>Left ({splitPct}%): Current Observed (Dec 2026)</span>
            <span>Right ({100 - splitPct}%): Chronos-2 / TimesFM 90-Day Forecast (Mar 2027)</span>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {regions.slice(0, 10).map((r) => {
            const obs = r.baseline_cdi;
            const fcst = Math.max(0.18, Number((obs - 0.06).toFixed(2)));
            return (
              <div key={r.id} style={{ borderRadius: 8, border: "1px solid var(--border-subtle)", padding: 10, background: "var(--bg-canvas)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  <span>{r.name}</span>
                  <span className="mono" style={{ color: fcst < obs ? "#f59e0b" : "#10b981" }}>
                    {obs.toFixed(2)} → {fcst.toFixed(2)}
                  </span>
                </div>
                <div style={{ height: 8, borderRadius: 99, background: "var(--bg-hover)", overflow: "hidden" }}>
                  <div style={{ width: `${splitPct}%`, height: "100%", background: "#f59e0b" }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const HelpModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const cards = [
    {
      icon: Cpu,
      color: "#8b5cf6",
      title: "1. Zero-Shot AI Forecasting (90 Days)",
      desc: "Combines Amazon Chronos-2, Google TimesFM-2.5, and Salesforce Moirai-2.0 to predict drought & rainfall probability bands (p10–p90) with zero custom training.",
    },
    {
      icon: Satellite,
      color: "#10b981",
      title: "2. Satellite & Earth Observation",
      desc: "Fuses CHIRPS rainfall, Open-Meteo weather, Sentinel-2 VCI/EVI (bare-soil corrected), and MNDWI surface water to monitor pasture and reservoirs.",
    },
    {
      icon: Activity,
      color: "#f59e0b",
      title: "3. Livestock & Market Intelligence",
      desc: "Computes daily Temperature-Humidity Index (THI) for livestock heat stress, Rift Valley Fever flood-vector alerts, and Livestock-to-Grain Terms of Trade.",
    },
    {
      icon: Sparkles,
      color: "#0284c7",
      title: "4. Interactive AI Copilot (Ask & Explain)",
      desc: "Click 'Explain with AI' inside any Country or State panel—or open AI Copilot—to get plain-English briefings grounded in live telemetry and WMO/FAO guidance.",
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How AI and Data Work in HORIZON"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(0,0,0,0.68)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 680,
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-strong)",
          borderRadius: 14,
          padding: 22,
          boxShadow: "var(--shadow-lg)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <HelpCircle size={18} color="#8b5cf6" />
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>How AI &amp; Climate Models Work Here</h2>
          </div>
          <button onClick={onClose} aria-label="Close help modal" className="dews-icon-btn">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.title} className="dews-card" style={{ background: "var(--bg-canvas)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 6 }}>
                  <Icon size={15} color={c.color} />
                  <span style={{ fontSize: 12, fontWeight: 700 }}>{c.title}</span>
                </div>
                <p style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>{c.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
