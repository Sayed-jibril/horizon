import React, { useState } from "react";
import { Download } from "lucide-react";

interface Props {
  regionName: string;
  activeDekadLabel?: string;
  history: Array<{
    dekad: string;
    cdi: number;
    vci: number;
    rain_mm: number;
    rain_5yr_avg_mm: number;
  }>;
  forecast: Array<{
    dekad: string;
    cdi_p10: number;
    cdi_p50: number;
    cdi_p90: number;
    rain_p50_mm: number;
  }>;
}

export const TimeSeriesChart: React.FC<Props> = ({ regionName, activeDekadLabel, history, forecast }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const allPoints = [
    ...history.map((h) => ({
      label: h.dekad,
      val: h.cdi,
      p10: h.cdi,
      p90: h.cdi,
      rain: h.rain_mm,
      isFcst: false,
    })),
    ...forecast.map((f) => ({
      label: f.dekad,
      val: f.cdi_p50,
      p10: f.cdi_p10,
      p90: f.cdi_p90,
      rain: f.rain_p50_mm,
      isFcst: true,
    })),
  ];

  const width = 332;
  const height = 165;
  const padL = 28;
  const padR = 10;
  const padT = 14;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yMin = 0.0;
  const yMax = 1.4;
  const xPos = (i: number) => padL + (i / Math.max(1, allPoints.length - 1)) * plotW;
  const yPos = (v: number) => padT + (1 - (Math.min(yMax, Math.max(yMin, v)) - yMin) / (yMax - yMin)) * plotH;

  const histEndIdx = history.length - 1;
  const histPath = allPoints
    .slice(0, history.length)
    .map((p, i) => `${i === 0 ? "M" : "L"}${xPos(i).toFixed(1)},${yPos(p.val).toFixed(1)}`)
    .join(" ");

  const fcstPath = allPoints
    .slice(histEndIdx)
    .map((p, i) => `${i === 0 ? "M" : "L"}${xPos(histEndIdx + i).toFixed(1)},${yPos(p.val).toFixed(1)}`)
    .join(" ");

  const coneUpper = allPoints
    .slice(histEndIdx)
    .map((p, i) => `${xPos(histEndIdx + i).toFixed(1)},${yPos(p.p90).toFixed(1)}`);
  const coneLower = allPoints
    .slice(histEndIdx)
    .reverse()
    .map((p, i) => `${xPos(allPoints.length - 1 - i).toFixed(1)},${yPos(p.p10).toFixed(1)}`);
  const conePolygon = [...coneUpper, ...coneLower].join(" ");

  const handleDownloadCsv = () => {
    const rows = [
      "dekad,type,cdi_p50,cdi_p10,cdi_p90,rain_mm",
      ...allPoints.map((p) => `${p.label},${p.isFcst ? "forecast" : "observed"},${p.val},${p.p10},${p.p90},${p.rain}`),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${regionName.toLowerCase().replace(/\s+/g, "_")}_cdi_forecast.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeTimelineIdx = activeDekadLabel
    ? allPoints.findIndex((p) => p.label === activeDekadLabel.split(" ")[0])
    : -1;
  const activePt =
    (hoverIdx !== null
      ? allPoints[hoverIdx]
      : activeTimelineIdx >= 0
      ? allPoints[activeTimelineIdx]
      : allPoints[histEndIdx]) ?? allPoints[allPoints.length - 1];

  if (!activePt) {
    return null;
  }

  return (
    <div style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", borderRadius: 8, padding: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>
            CDI History + 90-Day Zero-Shot Forecast
          </div>
          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
            {activePt.label} ({activePt.isFcst ? "Forecast p50" : "Observed"}):{" "}
            <span className="mono" style={{ color: "var(--accent-drought)", fontWeight: 600 }}>
              {activePt.val.toFixed(2)}
            </span>{" "}
            {activePt.isFcst && (
              <span className="mono" style={{ color: "var(--text-secondary)" }}>
                [{activePt.p10.toFixed(2)}–{activePt.p90.toFixed(2)}]
              </span>
            )}
          </div>
        </div>
        <button
          onClick={handleDownloadCsv}
          title="Export CSV"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            fontSize: 10,
            padding: "4px 7px",
            borderRadius: 5,
            border: "1px solid var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <Download size={11} /> CSV
        </button>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Threshold bands */}
        <rect x={padL} y={yPos(0.6)} width={plotW} height={yPos(0.0) - yPos(0.6)} fill="rgba(239, 68, 68, 0.08)" />
        <line x1={padL} y1={yPos(0.6)} x2={width - padR} y2={yPos(0.6)} stroke="rgba(239, 68, 68, 0.35)" strokeDasharray="3 3" strokeWidth={1} />
        <line x1={padL} y1={yPos(1.0)} x2={width - padR} y2={yPos(1.0)} stroke="rgba(148, 163, 184, 0.25)" strokeDasharray="2 2" strokeWidth={1} />

        {/* Y-axis ticks */}
        {[0.2, 0.6, 1.0, 1.4].map((t) => (
          <text key={t} x={padL - 4} y={yPos(t) + 3} fontSize="8.5" fill="var(--text-secondary)" textAnchor="end" className="mono">
            {t.toFixed(1)}
          </text>
        ))}

        {/* Forecast divider */}
        <line
          x1={xPos(histEndIdx)}
          y1={padT}
          x2={xPos(histEndIdx)}
          y2={height - padB}
          stroke="var(--border-strong)"
          strokeDasharray="2 2"
        />

        {/* Forecast P10-P90 uncertainty cone */}
        <polygon points={conePolygon} fill="rgba(139, 92, 246, 0.22)" />

        {/* Observed & Forecast Lines */}
        <path d={histPath} fill="none" stroke="#f59e0b" strokeWidth={2} strokeLinejoin="round" />
        <path d={fcstPath} fill="none" stroke="#8b5cf6" strokeWidth={2} strokeDasharray="4 3" strokeLinejoin="round" />

        {/* X-axis labels */}
        {[0, 12, histEndIdx, allPoints.length - 1].map((idx) => (
          <text
            key={idx}
            x={xPos(idx)}
            y={height - 6}
            fontSize="8.5"
            fill="var(--text-secondary)"
            textAnchor={idx === allPoints.length - 1 ? "end" : "middle"}
            className="mono"
          >
            {allPoints[idx]?.label}
          </text>
        ))}

        {/* Active Timeline Cursor */}
        {activeDekadLabel && allPoints.some((p) => p.label === activeDekadLabel.split(" ")[0]) && (() => {
          const cIdx = allPoints.findIndex((p) => p.label === activeDekadLabel.split(" ")[0]);
          return (
            <line
              x1={xPos(cIdx)}
              y1={padT}
              x2={xPos(cIdx)}
              y2={height - padB}
              stroke="#06b6d4"
              strokeWidth={1.5}
              strokeDasharray="2 2"
            />
          );
        })()}

        {/* Interactive hover targets */}
        {allPoints.map((p, i) => (
          <g key={p.label}>
            {hoverIdx === i && (
              <>
                <line x1={xPos(i)} y1={padT} x2={xPos(i)} y2={height - padB} stroke="var(--text-muted)" strokeWidth={0.8} />
                <circle cx={xPos(i)} cy={yPos(p.val)} r={3.5} fill={p.isFcst ? "#8b5cf6" : "#f59e0b"} stroke="#fff" strokeWidth={1} />
              </>
            )}
            <rect
              x={xPos(i) - plotW / allPoints.length / 2}
              y={padT}
              width={plotW / allPoints.length}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          </g>
        ))}
      </svg>

      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9.5, color: "var(--text-muted)", marginTop: 4 }}>
        <span>— Observed CDI</span>
        <span style={{ color: "#a78bfa" }}>--- Chronos-2 / TimesFM p10–p90</span>
      </div>
    </div>
  );
};
