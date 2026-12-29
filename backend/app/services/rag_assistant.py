"""
100% Real-Time Analytical Climate, Drought, Water & Livestock AI Copilot.
Queries live Open-Meteo 92d+14d telemetry and live HDX CKAN datasets
for any of the 235 world countries or any selected state/region.
"""

from __future__ import annotations

import asyncio
import datetime as dt
import re
from typing import Any, Dict, List, Optional

from app.data.global_data import GLOBAL_MARKETS, GLOBAL_REGIONS, GLOBAL_WATERPOINTS
from app.data.somalia_regions import REGIONS as SOMALIA_18_REGIONS
from app.services.climate_engine import (
    _get_cached,
    classify_cdi,
    compute_rvf_risk,
    compute_thi,
    fetch_hdx_country_datasets,
    fetch_point_live_telemetry,
    load_world_centroids,
)
from app.services.llm_router import generate_with_free_llm

KNOWLEDGE_BASE: List[Dict[str, str]] = [
    {
        "id": "kb_cdi",
        "source": "FAO / Copernicus GDO CDI",
        "topic": "drought cdi spi spei bare soil ndvi evi why cause driver",
        "text": "The Combined Drought Index (CDI) fuses real-time 90-day precipitation deficits (SPI-3), root-zone soil moisture anomalies (SMA), and vegetation moisture balance.",
    },
    {
        "id": "kb_enso",
        "source": "WMO / ICPAC Global Seasonal Outlook",
        "topic": "el nino la nina rainfall forecast seasonal monsoon outlook",
        "text": "ENSO and Indian Ocean Dipole (IOD) phases drive seasonal rainfall shifts. Our 90-day probabilistic cone (p10–p90) anchors directly to Open-Meteo's live 14-day forecast.",
    },
    {
        "id": "kb_eap",
        "source": "WMO EW4All / CGIAR Early Action Protocol",
        "topic": "action do help farmer pastoralist ngo prepare destocking water",
        "text": "When CDI < 0.50 or Livestock Risk >= 65/100, Early Action Protocols prioritize emergency borehole/reservoir rehabilitation, commercial livestock destocking, and targeted feed.",
    },
    {
        "id": "kb_rvf",
        "source": "FAO / WOAH Animal Health Advisory",
        "topic": "rvf rift valley fever flood disease mosquito livestock heat thi",
        "text": "Temperature-Humidity Index (THI >= 84) indicates severe livestock heat stress, while 7-day rain > 50mm in riverine basins triggers Rift Valley Fever mosquito vector alerts.",
    },
]


def _all_searchable_entities() -> List[Dict[str, Any]]:
    entities: List[Dict[str, Any]] = []
    curated_by_iso = {r["iso_num"]: r for r in GLOBAL_REGIONS}

    # Add Somalia 18 regions first
    for sr in SOMALIA_18_REGIONS:
        entities.append({
            "kind": "state",
            "id": sr["id"],
            "iso_num": "706",
            "name": sr["name"],
            "capital": sr.get("capital", ""),
            "zone": f"Somalia ({sr['zone']})",
            "basin": sr.get("basin", "National Basin"),
            "livelihood": sr.get("livelihood", "Pastoral & Agro-pastoral"),
            "centroid": sr["centroid"],
        })

    # Add all 235 world countries
    for wc in load_world_centroids():
        cur = curated_by_iso.get(wc["iso_num"])
        entities.append({
            "kind": "country",
            "id": cur["id"] if cur else f"iso_{wc['iso_num']}",
            "iso_num": wc["iso_num"],
            "name": wc["name"],
            "capital": cur["capital"] if cur else "",
            "zone": cur["zone"] if cur else "Global Monitored Territory",
            "basin": cur["basin"] if cur else "National Watersheds",
            "livelihood": cur["livelihood"] if cur else "Mixed Agriculture & Pastoral Systems",
            "centroid": wc["centroid"],
        })
    return entities


def find_mentioned_entities(text: str) -> List[Dict[str, Any]]:
    lower = text.lower()
    found: List[Dict[str, Any]] = []
    seen_names = set()
    for ent in _all_searchable_entities():
        name = ent["name"].lower()
        cap = str(ent.get("capital", "")).lower()
        name_match = bool(re.search(rf"\b{re.escape(name)}\b", lower))
        cap_match = bool(cap and len(cap) > 3 and re.search(rf"\b{re.escape(cap)}\b", lower))
        if (name_match or cap_match) and name not in seen_names:
            seen_names.add(name)
            found.append(ent)
    return found


def _detect_intent(q_lower: str) -> str:
    if any(w in q_lower for w in ("why", "cause", "driver", "reason", "happening")):
        return "drivers"
    if any(w in q_lower for w in ("forecast", "future", "next", "90", "predict", "outlook", "will it")):
        return "forecast"
    if any(w in q_lower for w in ("action", "should", "recommend", "what to do", "prepare", "help", "mitigate")):
        return "action"
    if any(w in q_lower for w in ("water", "borehole", "reservoir", "thi", "heat", "livestock", "market", "goat", "cattle")):
        return "livestock_water"
    return "overview"


def _format_live_analysis(
    ent: Dict[str, Any],
    live: Dict[str, Any],
    intent: str,
    state_name: Optional[str] = None,
) -> str:
    cdi = live["baseline_cdi"]
    cdi_class = live["cdi_class"]
    vci = live["baseline_vci"]
    spi3 = live["baseline_spi3"]
    sma = live["baseline_sma"]
    rain_90d = live.get("rain_90d_mm", 0.0)
    rain_7d = live.get("rain_7d_mm", 0.0)
    tmax = live.get("current_tmax_c", 28.0)
    thi = live.get("current_thi", 75.0)
    thi_level = live.get("current_thi_level", "Normal")
    livestock_risk = live.get("livestock_risk", 35)
    obs_at = live.get("observed_at_utc", "Live")

    fcst_list = live.get("forecast_90d") or []
    fcst_end = fcst_list[-1] if fcst_list else {"cdi_p50": cdi, "cdi_p10": cdi, "cdi_p90": cdi, "dekad": "90d", "rain_p50_mm": 0.0}
    trend_dir = "worsening" if fcst_end["cdi_p50"] < cdi - 0.02 else "improving" if fcst_end["cdi_p50"] > cdi + 0.02 else "steady"

    header = f"{state_name}, {ent['name']}" if state_name else f"{ent['name']}" + (f" ({ent['capital']})" if ent.get("capital") else "")
    rid = ent["id"]
    reg_water = [w for w in GLOBAL_WATERPOINTS if w["region_id"] == rid]
    reg_mkt = [m for m in GLOBAL_MARKETS if m["region_id"] == rid]

    if intent == "drivers":
        driver = "90-day rainfall deficit" if spi3 < -0.8 else "high evapotranspiration & soil moisture loss" if sma < -0.5 else "seasonal rainfall variability"
        return (
            f"**Real-Time Drought Drivers — {header} ({cdi_class})**\n"
            f"• **Observed 90d Rain:** `{rain_90d} mm` (`SPI-3: {spi3}`) | **Soil Moisture Anomaly:** `{sma}`\n"
            f"• **Primary Driver:** {driver} (Current Max Temp: `{tmax}°C`).\n"
            f"• **Composite Status:** CDI `{cdi:.2f}` · Pasture VCI `{vci}%` · Livestock Risk `{livestock_risk}/100` *(Live {obs_at})*."
        )

    if intent == "forecast":
        return (
            f"**Real-Time 90-Day Forecast — {header}**\n"
            f"• **Next 7 Days (Open-Meteo):** `{rain_7d} mm` expected | **Current CDI:** `{cdi:.2f}` ({cdi_class}).\n"
            f"• **90-Day Trajectory:** Projected **{trend_dir}** toward median CDI `{fcst_end['cdi_p50']:.2f}` (`{fcst_end['cdi_p10']:.2f}–{fcst_end['cdi_p90']:.2f}`) by `{fcst_end['dekad']}`."
        )

    if intent == "action":
        actions = []
        if cdi < 0.6 or livestock_risk >= 65:
            actions.append("Activate **emergency water-point support & trucking** in dry grazing corridors.")
            actions.append("Initiate **early livestock destocking & feed supplementation** while body condition holds.")
        elif cdi < 0.8:
            actions.append("Monitor reservoir/berkad drawdown and pre-position **veterinary & water subsidies**.")
        else:
            actions.append("Maintain **routine seasonal monitoring** and protect watershed reserves.")
        return (
            f"**Early Action Plan — {header} ({cdi_class})**\n"
            + "\n".join(f"• {a}" for a in actions)
            + f"\n• **Live Telemetry:** CDI `{cdi:.2f}` | 7d Rain `{rain_7d} mm` | THI `{thi}` ({thi_level})."
        )

    if intent == "livestock_water":
        rvf = compute_rvf_risk(rain_7d, vci, ent.get("basin", ""))
        wp_str = f"{reg_water[0]['name']} ({reg_water[0]['status']}, ${reg_water[0]['water_price_usd_200l']:.2f}/200L)" if reg_water else "Querying live OpenStreetMap waterpoints in panel."
        mkt_str = f"{reg_mkt[0]['name']}: Goat ${reg_mkt[0]['goat_price_usd']:.0f}, ToT {reg_mkt[0]['tot_ratio']} ({reg_mkt[0]['alert']})" if reg_mkt else "Regional market telemetry."
        return (
            f"**Live Water & Livestock Intelligence — {header}**\n"
            f"• **Heat Stress (THI):** `{thi}` ({thi_level}) | **RVF Risk:** `{rvf['risk']}`\n"
            f"• **Livestock Risk:** `{livestock_risk}/100` | **Pasture VCI:** `{vci}%` | **90d Rain:** `{rain_90d} mm`\n"
            f"• **Water:** {wp_str} | **Market:** {mkt_str}"
        )

    return (
        f"**{header} — {ent.get('zone', 'Global')} | {cdi_class} *(Live {obs_at})***\n"
        f"• **Real-Time Telemetry:** CDI `{cdi:.2f}` | SPI-3 `{spi3}` | Pasture VCI `{vci}%` | Livestock Risk `{livestock_risk}/100`\n"
        f"• **Rainfall:** `{rain_90d} mm` (past 90d) | `{rain_7d} mm` (next 7d Open-Meteo forecast)\n"
        f"• **90-Day AI Outlook:** Projected **{trend_dir}** toward CDI `{fcst_end['cdi_p50']:.2f}` (`{fcst_end['cdi_p10']:.2f}–{fcst_end['cdi_p90']:.2f}`)."
    )


async def answer_english_query(
    query: str,
    region_id: Optional[str] = None,
    state_name: Optional[str] = None,
    context_country_name: Optional[str] = None,
    context_lat: Optional[float] = None,
    context_lon: Optional[float] = None,
    model_choice: str = "auto",
) -> Dict[str, Any]:
    q_lower = query.lower()
    intent = _detect_intent(q_lower)

    kb_match = KNOWLEDGE_BASE[0]
    best_score = -1
    for item in KNOWLEDGE_BASE:
        score = sum(1 for kw in item["topic"].split() if kw in q_lower)
        if score > best_score:
            best_score = score
            kb_match = item

    mentioned = find_mentioned_entities(query)
    global_live = _get_cached("global_live_235") or {}

    async def get_live_for(ent: Dict[str, Any], st_name: Optional[str] = None) -> Dict[str, Any]:
        if not st_name and ent["iso_num"] in global_live:
            return global_live[ent["iso_num"]]
        lon, lat = ent["centroid"]
        return await fetch_point_live_telemetry(lat, lon, f"{ent['id']}_{st_name or 'nat'}")

    async def maybe_llm(
        det_answer: str,
        reg_id: Optional[str],
        reg_name: str,
        cites: List[str],
    ) -> Dict[str, Any]:
        llm_text, _used_model = await generate_with_free_llm(query, det_answer, model_choice)
        return {
            "language": "en",
            "region_id": reg_id,
            "region_name": reg_name,
            "answer": llm_text if llm_text else det_answer,
            "citations": ["HORIZON Intelligence Engine"] + cites,
        }

    # 1. Multi-entity comparison
    if len(mentioned) >= 2:
        targets = mentioned[:3]
        live_results = await asyncio.gather(*[get_live_for(e) for e in targets])
        blocks = [_format_live_analysis(e, lv, intent) for e, lv in zip(targets, live_results)]
        names = " vs. ".join(e["name"] for e in targets)
        det = f"**Live Multi-Region Comparison ({names})**\n\n" + "\n\n".join(blocks) + f"\n\n**Guidance ({kb_match['source']}):** {kb_match['text']}"
        return await maybe_llm(det, targets[0]["id"], names, ["Open-Meteo Live 92d+14d API", kb_match["source"]])

    # 2. Single mentioned country or Somalia region
    if len(mentioned) == 1:
        ent = mentioned[0]
        use_state = state_name if (state_name and ent["kind"] == "country") else None
        live, hdx = await asyncio.gather(
            get_live_for(ent, use_state),
            fetch_hdx_country_datasets(f"{ent['name']} drought"),
        )
        hdx_note = ""
        if hdx.get("datasets"):
            ds = hdx["datasets"][0]
            hdx_note = f"\n• **Latest HDX Dataset:** *{ds['title']}* (updated `{ds['last_modified']}`)"
        det = _format_live_analysis(ent, live, intent, use_state) + hdx_note + f"\n\n**Guidance ({kb_match['source']}):** {kb_match['text']}"
        return await maybe_llm(det, ent["id"], ent["name"], ["Open-Meteo Live 92d+14d API", "HDX CKAN Live API", kb_match["source"]])

    # 3. General guidance query
    if any(k in q_lower for k in ("el nino", "la nina", "enso", "guidance", "how ai", "how does")):
        det = f"**Global Seasonal & Real-Time AI Guidance**\n\n{kb_match['text']}\n\nAsk about **any country or state** (e.g., *'Why is Awdal in drought?'*, *'Compare France and Morocco'*, or *'What is the 90-day forecast for Texas?'*)."
        return await maybe_llm(det, region_id, "Global", [kb_match["source"]])

    # 4. Active UI country/state context (all 235 countries & 4,593 states!)
    if region_id or context_country_name:
        ent = {
            "kind": "country",
            "id": region_id or "active",
            "iso_num": region_id.replace("iso_", "") if region_id else "",
            "name": context_country_name or "Selected Region",
            "capital": "",
            "zone": "Global Monitored Territory",
            "basin": "National Watersheds",
            "centroid": [context_lon or 20.0, context_lat or 15.0],
        }
        live = await get_live_for(ent, state_name)
        det = _format_live_analysis(ent, live, intent, state_name) + f"\n\n**Guidance ({kb_match['source']}):** {kb_match['text']}"
        return await maybe_llm(det, ent["id"], ent["name"], ["Open-Meteo Live 92d+14d API", kb_match["source"]])

    det = f"**Global Real-Time Climate Copilot**\n\nClick any country or state on the map—or name any country (e.g., *'Compare Japan and Brazil'* or *'Why is Sudan in drought?'*)—for live Open-Meteo 92-day + 14-day analysis.\n\n**Guidance ({kb_match['source']}):** {kb_match['text']}"
    return await maybe_llm(det, None, "Global", [kb_match["source"]])


def generate_cap_alert(region: Dict[str, Any]) -> Dict[str, Any]:
    cdi = region["baseline_cdi"]
    cdi_class = classify_cdi(cdi)
    severity = "Extreme" if cdi < 0.4 else "Severe" if cdi < 0.6 else "Moderate"
    urgency = "Immediate" if cdi < 0.5 else "Expected"
    now_iso = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    sms_en = (
        f"ALERT ({region['name']}): {cdi_class} Drought (CDI {cdi:.2f}). "
        f"Pasture VCI {region['baseline_vci']}%. Conserve water & activate livestock Early Action."
    )[:160]

    radio_en = (
        f"Real-Time Climate & Livestock Advisory for {region['name']}: "
        f"Live Open-Meteo & satellite telemetry indicate '{cdi_class}' conditions with a Combined Drought Index of {cdi:.2f} "
        f"and pasture condition at {region['baseline_vci']}%. Cooperatives are advised to prioritize water conservation and monitor livestock heat stress."
    )

    return {
        "cap_version": "1.2",
        "identifier": f"GLB-DEWS-{region['id'].upper()}-{now_iso[:10]}",
        "sender": "alerts@global-climate-intel.org",
        "sent": now_iso,
        "status": "Actual",
        "msgType": "Alert",
        "scope": "Public",
        "info": {
            "category": "Met",
            "event": f"Drought & Pasture Stress ({cdi_class})",
            "urgency": urgency,
            "severity": severity,
            "certainty": "Observed",
            "area": {"areaDesc": f"{region['name']}", "centroid": region["centroid"]},
            "headline_en": f"{severity} Drought & Forage Alert for {region['name']}",
            "sms_en_160": sms_en,
            "radio_script_en": radio_en,
        },
    }
