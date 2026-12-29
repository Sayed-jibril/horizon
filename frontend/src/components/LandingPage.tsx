import React, { useEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import { feature as topojsonFeature } from "topojson-client";
import worldAtlas from "world-atlas/countries-50m.json";

interface Props {
  onEnter: () => void;
}

interface GlobeRing {
  pts: Array<[number, number]>; // [latRad, lonRad]
}

/**
 * Full-screen interactive 3D Living Earth & Biosphere Landing Page.
 * Projects real 3D-rotated world continents from world-atlas onto a shaded sphere,
 * layered with undulating aurora curtains, 3 orbital Earth-observation satellites,
 * curved jet-stream/monsoon ribbons, pulsing climate telemetry nodes, and mouse parallax.
 */
export const LandingPage: React.FC<Props> = ({ onEnter }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Smooth mouse parallax
    let targetMx = 0;
    let targetMy = 0;
    let mx = 0;
    let my = 0;

    const onPointerMove = (e: PointerEvent) => {
      targetMx = (e.clientX / Math.max(1, width) - 0.5) * 2;
      targetMy = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    // Extract & decimate real continental polygons once for crisp 60fps 3D projection
    const globeRings: GlobeRing[] = [];
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const countries = topojsonFeature(worldAtlas as any, (worldAtlas as any).objects.countries) as any;
      for (const feat of countries.features || []) {
        if (String(feat.id) === "010") continue; // skip Antarctica for cleaner silhouette
        const geom = feat.geometry;
        if (!geom) continue;
        const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
        for (const poly of polys) {
          const outer = poly[0];
          if (!outer || outer.length < 4) continue;
          const step = Math.max(1, Math.floor(outer.length / 42));
          const pts: Array<[number, number]> = [];
          for (let i = 0; i < outer.length; i += step) {
            const [lonDeg, latDeg] = outer[i];
            pts.push([(latDeg * Math.PI) / 180, (lonDeg * Math.PI) / 180]);
          }
          if (pts.length >= 3) globeRings.push({ pts });
        }
      }
    } catch {
      // Fallback gracefully if topojson fails
    }

    // Parallax starfield
    const stars = Array.from({ length: 185 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.45 + Math.random() * 1.4,
      a: 0.16 + Math.random() * 0.62,
      depth: 0.25 + Math.random() * 0.95,
      phase: Math.random() * Math.PI * 2,
    }));

    // Curved multi-segment atmospheric jet-streams & monsoon ribbons
    const streams = Array.from({ length: 135 }, (_, i) => ({
      lat: (Math.random() - 0.5) * Math.PI * 0.86,
      lon: Math.random() * Math.PI * 2,
      speed: 0.0035 + Math.random() * 0.0062,
      waveAmp: 0.014 + Math.random() * 0.036,
      waveFreq: 2 + Math.floor(Math.random() * 4),
      len: 0.16 + Math.random() * 0.25,
      hue:
        i % 4 === 0
          ? "56, 189, 248"
          : i % 4 === 1
          ? "16, 185, 129"
          : i % 4 === 2
          ? "45, 212, 191"
          : "245, 158, 11",
      alpha: 0.26 + Math.random() * 0.46,
    }));

    // Pulsing environmental telemetry hubs
    const hubs: Array<{ lat: number; lon: number; color: string; phase: number }> = [
      { lat: (5.5 * Math.PI) / 180, lon: (45.8 * Math.PI) / 180, color: "245, 158, 11", phase: 0.0 },   // Horn of Africa
      { lat: (13.5 * Math.PI) / 180, lon: (2.1 * Math.PI) / 180, color: "245, 158, 11", phase: 1.1 },   // Sahel
      { lat: (-3.4 * Math.PI) / 180, lon: (-62.2 * Math.PI) / 180, color: "16, 185, 129", phase: 2.2 }, // Amazon
      { lat: (20.5 * Math.PI) / 180, lon: (78.9 * Math.PI) / 180, color: "56, 189, 248", phase: 3.3 },  // South Asia
      { lat: (39.8 * Math.PI) / 180, lon: (-98.5 * Math.PI) / 180, color: "56, 189, 248", phase: 4.4 }, // North America
      { lat: (-25.2 * Math.PI) / 180, lon: (133.7 * Math.PI) / 180, color: "45, 212, 191", phase: 5.2 }, // Oceania
    ];

    // Ambient floating biosphere particles
    const spores = Array.from({ length: 48 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.00024,
      vy: -0.00014 - Math.random() * 0.00032,
      r: 0.9 + Math.random() * 2.0,
      hue: Math.random() > 0.4 ? "16, 185, 129" : "56, 189, 248",
      alpha: 0.14 + Math.random() * 0.3,
    }));

    let t = 0;
    const render = () => {
      t += 0.006;
      mx += (targetMx - mx) * 0.055;
      my += (targetMy - my) * 0.055;

      // 1. Deep cosmic sky
      const bgGrad = ctx.createRadialGradient(
        width * 0.5 + mx * 24,
        height * 0.54 + my * 18,
        30,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.92
      );
      bgGrad.addColorStop(0, "#0b274d");
      bgGrad.addColorStop(0.4, "#06152d");
      bgGrad.addColorStop(0.76, "#030a18");
      bgGrad.addColorStop(1, "#01040a");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Parallax starfield
      for (const s of stars) {
        const twinkle = s.a * (0.58 + 0.42 * Math.sin(t * 2.3 + s.phase));
        const sx = (s.x * width - mx * 18 * s.depth + width) % width;
        const sy = (s.y * height - my * 14 * s.depth + height) % height;
        ctx.fillStyle = `rgba(226, 232, 240, ${twinkle.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Globe geometry
      const radius = Math.min(width, height) * (width < 640 ? 0.39 : 0.36);
      const cx = width * 0.5 + mx * 14;
      const cy = height * (width < 640 ? 0.55 : 0.57) + my * 10;
      const rot = t * 0.28 + mx * 0.16;
      const tilt = 0.24 + my * 0.08;

      // 3. Undulating volumetric aurora curtain above Earth
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let band = 0; band < 2; band++) {
        ctx.beginPath();
        const baseY = cy - radius * (0.95 + band * 0.12);
        for (let i = 0; i <= 24; i++) {
          const frac = i / 24;
          const ax = cx - radius * 1.15 + frac * radius * 2.3;
          const wave = Math.sin(frac * 5.5 + t * 1.4 + band * 1.6) * (radius * 0.09);
          const ay = baseY + wave + Math.pow(frac - 0.5, 2) * radius * 0.65;
          if (i === 0) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        const aurGrad = ctx.createLinearGradient(cx - radius, baseY, cx + radius, baseY);
        aurGrad.addColorStop(0, "rgba(16, 185, 129, 0)");
        aurGrad.addColorStop(0.35, band === 0 ? "rgba(16, 185, 129, 0.22)" : "rgba(56, 189, 248, 0.18)");
        aurGrad.addColorStop(0.65, band === 0 ? "rgba(56, 189, 248, 0.22)" : "rgba(139, 92, 246, 0.16)");
        aurGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.strokeStyle = aurGrad;
        ctx.lineWidth = radius * 0.14;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      ctx.restore();

      // 4. Outer multi-stop atmospheric halo
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.88, cx, cy, radius * 1.5);
      halo.addColorStop(0, "rgba(56, 189, 248, 0.28)");
      halo.addColorStop(0.35, "rgba(16, 185, 129, 0.14)");
      halo.addColorStop(0.7, "rgba(14, 165, 233, 0.04)");
      halo.addColorStop(1, "rgba(2, 132, 199, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Helper for tilted orbital satellite rings
      const drawOrbitRing = (
        inclination: number,
        rxMul: number,
        ryMul: number,
        phaseOffset: number,
        speedMul: number,
        ringColor: string,
        front: boolean
      ) => {
        const rx = radius * rxMul;
        const ry = radius * ryMul;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(inclination);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 1.05;
        ctx.stroke();

        const satAngle = t * speedMul + phaseOffset;
        const isFrontSat = Math.sin(satAngle) >= 0;
        if (isFrontSat === front) {
          const sx = Math.cos(satAngle) * rx;
          const sy = Math.sin(satAngle) * ry;
          const satGlow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 15);
          satGlow.addColorStop(0, "rgba(186, 230, 253, 0.98)");
          satGlow.addColorStop(0.4, "rgba(16, 185, 129, 0.45)");
          satGlow.addColorStop(1, "rgba(56, 189, 248, 0)");
          ctx.fillStyle = satGlow;
          ctx.beginPath();
          ctx.arc(sx, sy, 15, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };

      drawOrbitRing(-0.34, 1.28, 0.37, 0.6, 1.15, "rgba(56, 189, 248, 0.16)", false);
      drawOrbitRing(0.42, 1.34, 0.35, 3.7, 0.9, "rgba(16, 185, 129, 0.14)", false);
      drawOrbitRing(-0.78, 1.22, 0.32, 2.1, 1.35, "rgba(45, 212, 191, 0.12)", false);

      // 5. Globe ocean sphere
      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.35,
        cy - radius * 0.35,
        radius * 0.08,
        cx,
        cy,
        radius
      );
      sphereGrad.addColorStop(0, "#1b5e8f");
      sphereGrad.addColorStop(0.46, "#0b2c52");
      sphereGrad.addColorStop(0.84, "#05142b");
      sphereGrad.addColorStop(1, "#020814");
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Clip interior to Earth sphere for clean continents, graticule & streams
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      const cosTilt = Math.cos(tilt);
      const sinTilt = Math.sin(tilt);
      const project = (lat: number, lon: number) => {
        const l = lon + rot;
        const cosLat = Math.cos(lat);
        const x0 = cosLat * Math.sin(l);
        const y0 = Math.sin(lat);
        const z0 = cosLat * Math.cos(l);
        const y1 = y0 * cosTilt - z0 * sinTilt;
        const z1 = y0 * sinTilt + z0 * cosTilt;
        return {
          x: cx + x0 * radius,
          y: cy - y1 * radius,
          z: z1,
        };
      };

      // Subtle graticule
      ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
      ctx.lineWidth = 0.75;
      for (let latDeg = -60; latDeg <= 60; latDeg += 30) {
        ctx.beginPath();
        let started = false;
        for (let lonDeg = 0; lonDeg <= 360; lonDeg += 8) {
          const p = project((latDeg * Math.PI) / 180, (lonDeg * Math.PI) / 180);
          if (p.z > 0) {
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }

      // Real 3D-projected continents with glowing coastlines
      const landGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      landGrad.addColorStop(0, "rgba(16, 185, 129, 0.42)");
      landGrad.addColorStop(0.55, "rgba(20, 184, 166, 0.34)");
      landGrad.addColorStop(1, "rgba(245, 158, 11, 0.28)");
      ctx.fillStyle = landGrad;
      ctx.strokeStyle = "rgba(110, 231, 183, 0.46)";
      ctx.lineWidth = 0.9;

      for (const ring of globeRings) {
        let visibleCount = 0;
        const projPts: Array<{ x: number; y: number; z: number }> = [];
        for (let i = 0; i < ring.pts.length; i++) {
          const p = project(ring.pts[i][0], ring.pts[i][1]);
          projPts.push(p);
          if (p.z > -0.05) visibleCount++;
        }
        if (visibleCount < 3) continue;

        ctx.beginPath();
        for (let i = 0; i < projPts.length; i++) {
          const p = projPts[i];
          // Clamp points slightly behind limb onto horizon edge for clean silhouette
          let px = p.x;
          let py = p.y;
          if (p.z < 0) {
            const dx = px - cx;
            const dy = py - cy;
            const dist = Math.hypot(dx, dy) || 1;
            px = cx + (dx / dist) * radius;
            py = cy + (dy / dist) * radius;
          }
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Curved multi-segment atmospheric jet-streams
      ctx.lineCap = "round";
      for (const st of streams) {
        st.lon += st.speed;
        const p0 = project(st.lat + Math.sin(st.lon * st.waveFreq) * st.waveAmp, st.lon - st.len);
        const p1 = project(st.lat + Math.sin((st.lon - st.len * 0.5) * st.waveFreq) * st.waveAmp, st.lon - st.len * 0.5);
        const p2 = project(st.lat + Math.sin(st.lon * st.waveFreq) * st.waveAmp, st.lon);
        if (p0.z > 0.06 && p1.z > 0.06 && p2.z > 0.06) {
          const alpha = st.alpha * Math.min(1, p2.z * 1.35);
          ctx.strokeStyle = `rgba(${st.hue}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.45;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
          ctx.stroke();
        }
      }

      // Pulsing environmental telemetry hubs
      for (const h of hubs) {
        const p = project(h.lat, h.lon);
        if (p.z > 0.08) {
          const wave = (t * 0.9 + h.phase) % 1;
          const ringR = 3 + wave * 16;
          const ringAlpha = (1 - wave) * 0.65 * Math.min(1, p.z * 1.5);
          ctx.strokeStyle = `rgba(${h.color}, ${ringAlpha.toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = `rgba(${h.color}, 0.95)`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Night-side terminator shadow for 3D depth
      const termGrad = ctx.createRadialGradient(
        cx - radius * 0.42,
        cy - radius * 0.36,
        radius * 0.15,
        cx,
        cy,
        radius * 1.05
      );
      termGrad.addColorStop(0, "rgba(255, 255, 255, 0.05)");
      termGrad.addColorStop(0.55, "rgba(2, 8, 23, 0)");
      termGrad.addColorStop(1, "rgba(2, 6, 18, 0.62)");
      ctx.fillStyle = termGrad;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

      ctx.restore();

      // Luminous Fresnel atmosphere rim
      const rimGrad = ctx.createRadialGradient(cx, cy, radius * 0.89, cx, cy, radius * 1.03);
      rimGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
      rimGrad.addColorStop(0.72, "rgba(56, 189, 248, 0.28)");
      rimGrad.addColorStop(1, "rgba(16, 185, 129, 0.5)");
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Front half of orbital rings
      drawOrbitRing(-0.34, 1.28, 0.37, 0.6, 1.15, "rgba(56, 189, 248, 0.32)", true);
      drawOrbitRing(0.42, 1.34, 0.35, 3.7, 0.9, "rgba(16, 185, 129, 0.28)", true);
      drawOrbitRing(-0.78, 1.22, 0.32, 2.1, 1.35, "rgba(45, 212, 191, 0.22)", true);

      // Ambient biosphere particles
      for (const sp of spores) {
        sp.x = (sp.x + sp.vx + 1) % 1;
        sp.y = (sp.y + sp.vy + 1) % 1;
        ctx.fillStyle = `rgba(${sp.hue}, ${sp.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sp.x * width, sp.y * height, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <main
      className="dews-landing"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        width: "100vw",
        height: "100dvh",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#01040a",
      }}
    >
      {/* Full-screen interactive 3D Earth & Biosphere animation */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          display: "block",
          pointerEvents: "none",
        }}
      />

      {/* Cinematic vignette scrim */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at 50% 48%, rgba(2,6,18,0.08) 0%, rgba(2,6,18,0.52) 66%, rgba(1,4,10,0.88) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Minimal hero typography floating above the living world */}
      <div
        className="dews-landing-hero"
        style={{
          position: "relative",
          zIndex: 2,
          textAlign: "center",
          padding: "0 clamp(20px, 5vw, 48px)",
          maxWidth: 780,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "clamp(14px, 2.4vh, 22px)",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 15px",
            borderRadius: 999,
            fontSize: "clamp(10px, 1.2vw, 11.5px)",
            fontWeight: 700,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "#e2e8f0",
            background: "rgba(15, 23, 42, 0.52)",
            border: "1px solid rgba(56, 189, 248, 0.36)",
            backdropFilter: "blur(12px)",
            boxShadow: "0 4px 24px rgba(2, 132, 199, 0.22)",
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: "#10b981",
              boxShadow: "0 0 10px #10b981",
            }}
          />
          Global Climate &amp; Environmental Intelligence
        </span>

        <h1
          style={{
            fontSize: "clamp(2.6rem, 6.8vw, 5.2rem)",
            fontWeight: 800,
            letterSpacing: "-0.035em",
            lineHeight: 1.03,
            background: "linear-gradient(135deg, #ffffff 0%, #bae6fd 50%, #6ee7b7 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            filter: "drop-shadow(0 10px 32px rgba(0, 0, 0, 0.62))",
          }}
        >
          HORIZON
        </h1>

        <p
          style={{
            fontSize: "clamp(0.98rem, 1.8vw, 1.22rem)",
            lineHeight: 1.62,
            color: "rgba(226, 232, 240, 0.92)",
            maxWidth: 600,
            textShadow: "0 2px 18px rgba(0, 0, 0, 0.78)",
          }}
        >
          Real-time drought early warning, pasture monitoring, water security, and livestock intelligence across 235 countries.
        </p>

        <button
          onClick={onEnter}
          className="dews-landing-cta"
          style={{
            marginTop: 8,
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "clamp(13px, 1.9vh, 16px) clamp(26px, 3.8vw, 38px)",
            borderRadius: 999,
            fontSize: "clamp(14px, 1.5vw, 16px)",
            fontWeight: 700,
            color: "#ffffff",
            background: "linear-gradient(135deg, #0284c7 0%, #0ea5e9 48%, #10b981 100%)",
            boxShadow: "0 14px 40px rgba(14, 165, 233, 0.45)",
            border: "1px solid rgba(255, 255, 255, 0.28)",
            backdropFilter: "blur(8px)",
          }}
        >
          Open HORIZON
          <ArrowRight size={18} />
        </button>
      </div>
    </main>
  );
};
