export type PillarId = "drought" | "pasture" | "water" | "livestock" | "rainfall";

export type LayerKey = "baseline_cdi" | "baseline_vci" | "baseline_mndwi" | "livestock_risk" | "baseline_spi3";

export type BasemapStyle = "osm" | "satellite" | "dark" | "light";

export interface RegionProperties {
  id: string;
  iso_num: string;
  name: string;
  capital: string;
  zone: string;
  basin: string;
  livelihood: string;
  centroid: [number, number];
  population: number;
  livestock_units: {
    camels: number;
    goats: number;
    sheep: number;
    cattle: number;
  };
  total_livestock: number;
  cropland_pct: number;
  rangeland_pct: number;
  baseline_cdi: number;
  baseline_spi3: number;
  baseline_vci: number;
  baseline_evi: number;
  baseline_mndwi: number;
  baseline_sma: number;
  livestock_risk?: number;
  rain_90d_mm?: number;
  rain_7d_mm?: number;
  observed_at_utc?: string;
  live?: boolean;
  is_priority?: boolean;
  recovery_status: string;
  persistence_months: number;
  cdi_class: string;
}

export interface RegionsSummary {
  extreme: number;
  severe: number;
  moderate: number;
  mild: number;
  normal: number;
  total_population_exposed: number;
}

export interface Waterpoint {
  id: string;
  name: string;
  region_id: string;
  type: string;
  coords: [number, number];
  status: "Operational" | "Stressed" | "Non-Functional";
  water_price_usd_200l: number;
  depth_m: number;
  mndwi_trend: string;
}

export interface Market {
  id: string;
  name: string;
  region_id: string;
  coords: [number, number];
  goat_price_usd: number;
  cattle_price_usd: number;
  grain_usd_kg: number;
  tot_ratio: number;
  tot_5yr_avg: number;
  alert: string;
}

export interface RegionDetailResponse {
  region: RegionProperties;
  live_weather: {
    source: string;
    live: boolean;
    observed_at_utc?: string;
    rain_90d_mm?: number;
    rain_7d_mm: number;
    rain_14d_mm: number;
    current_tmax_c: number;
    current_rh_pct: number;
    current_thi: number;
    current_thi_level: string;
    daily: Array<{
      date: string;
      tmax_c: number;
      tmin_c: number;
      precip_mm: number;
      et0_mm: number;
      rh_pct: number;
      thi: number;
      thi_level: string;
    }>;
  };
  livestock_health: {
    thi: { thi: number; level: string };
    rvf_risk: { risk: string; score: number; note: string };
  };
  series: {
    history: Array<{
      dekad: string;
      cdi: number;
      vci: number;
      rain_mm: number;
      rain_5yr_avg_mm: number;
    }>;
    forecast_90d: Array<{
      dekad: string;
      cdi_p10: number;
      cdi_p50: number;
      cdi_p90: number;
      rain_p50_mm: number;
    }>;
    model_ensemble: string[];
  };
  waterpoints: Waterpoint[];
  markets: Market[];
  cap_alert: {
    cap_version: string;
    identifier: string;
    sent: string;
    info: {
      event: string;
      urgency: string;
      severity: string;
      headline_en: string;
      sms_en_160: string;
      radio_script_en: string;
    };
  };
}

export interface FeedbackItem {
  id: string;
  region_id: string;
  reporter: string;
  category: string;
  message: string;
  timestamp: string;
}
