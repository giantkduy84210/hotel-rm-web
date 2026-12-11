/**
 * Types mirroring the FastAPI backend (hotel-rm-app/api.py + models/*).
 */

export interface Hotel {
  code: string;
  name: string;
  city: string;
  capacity: number;
  warmup_end: string;
}

export interface DashboardKpis {
  revenue: number;
  adr: number;
  occupancy_pct: number;
  cancellation_pct: number;
  capacity: number;
  nights: number;
}

export interface MonthlyRow {
  month: string;
  revenue: number | null;
  adr: number | null;
}

export interface SegmentRow {
  segment: string;
  revenue: number | null;
}

export interface OccupancyRow {
  date: string;
  rooms: number;
  capacity: number;
}

export interface DashboardData {
  kpis: DashboardKpis;
  monthly: MonthlyRow[];
  segments: SegmentRow[];
  occupancy: OccupancyRow[];
}

export interface DayOfWeekRow {
  day: string;
  avg_rooms: number;
}

export interface DayOfWeekResponse {
  rows: DayOfWeekRow[];
}

export interface GroupTransientRow {
  month: number;
  month_name: string;
  group_revenue: number;
  transient_revenue: number;
  total_revenue: number;
  group_pct: number | null;
  transient_pct: number | null;
}

export interface GroupTransientResponse {
  rows: GroupTransientRow[];
}

export interface LeadTimeRow {
  segment: string;
  median_lead_days: number;
  bookings: number;
}

export interface LeadTimeResponse {
  rows: LeadTimeRow[];
}

export interface ShowupRow {
  month: number;
  month_name: string;
  /** Null when the month has no on-the-books bookings at this cut-off. */
  showup_rate: number | null;
  n: number;
}

export interface ShowupResponse {
  cutoff_days?: number;
  rows: ShowupRow[];
}

export interface MonthlySummaryRow {
  month: number;
  month_name: string;
  avg_occ_pct: number | null;
  avg_adr: number | null;
  /** Revenue per available room for the month-of-year (exact ratio-of-sums). */
  revpar: number | null;
  /** Mean kept ADR of non-group booking-nights (the M2 displacement rate). */
  non_group_adr: number | null;
}

export interface MonthlySummaryResponse {
  rows: MonthlySummaryRow[];
}

export interface ForecastPoint {
  date: string;
  rooms: number;
}

export interface M1Result {
  model_id: "M1";
  hotel: string;
  method: string;
  horizon: number;
  forecast: ForecastPoint[];
  total_rooms: number;
  /** The KPI fact_scenario_run logs (total forecast rooms). */
  headline_kpi: number;
  /** Non-fatal notices, e.g. the auto method falling back to Holt-Winters
   *  when no backtest winner is stored. */
  warnings: string[];
}

export interface M1Params {
  hotel: string;
  horizon: number;
  method: string;
}

/** One night of the stay, as the quote counted it. */
export interface M2Night {
  date: string;
  /** Individual-guest rooms expected that night. */
  forecast_rooms: number;
  /** What individual guests usually pay in that night's month. */
  individual_rate: number;
  /** Individual rooms the group would push out that night. */
  rooms_lost: number;
  money_lost: number;
  /** That night's own lowest rate. */
  floor: number;
  /** Fewer than one individual room pushed out. */
  quiet: boolean;
}

export interface M2Result {
  model_id: "M2";
  hotel: string;
  arrival_date: string;
  nights: number;
  rooms: number;
  /** The rate the group asks for (null when none was entered). */
  p_L: number | null;
  p_H: number;
  mu: number;
  sigma: number;
  capacity: number;
  y_star: number | null;
  /** The lowest rate worth quoting, per room per night. */
  floor_rate: number;
  /** Same as floor_rate (kept for the run log). */
  breakeven_rate: number;
  /** Average individual-guest rate over the stay's nights. */
  reference_rate: number;
  max_discount_pct: number | null;
  /** The night with the highest own floor (null on a quiet stay). */
  decisive_night: string | null;
  quiet_stay: boolean;
  /** At the asking rate: the most rooms worth giving (null without one). */
  max_rooms_at_rate: number | null;
  all_rooms_fit: boolean | null;
  /** At the asking rate, for all rooms: revenue against keeping them. */
  delta_revenue: number | null;
  displaced_rooms: number;
  expected_rooms_used: number;
  /** Share of the block the group is expected to use. */
  pickup_share: number;
  pickup_basis: { days_ahead: number; on_books: number; arrived: number } | null;
  extra_spend: number;
  service_cost: number;
  nights_detail: M2Night[];
  forecast_method: string;
  transient_share: number;
  month: number;
  month_name: string;
  /** The KPI fact_scenario_run logs (the floor rate). */
  headline_kpi: number;
  /** Non-fatal notices. */
  warnings: string[];
}

export interface M2Params {
  hotel: string;
  arrival_date: string;
  nights: number;
  rooms: number;
  rate?: number;
  extra_spend?: number;
  service_cost?: number;
  p_H?: number;
}

export interface M2Defaults {
  hotel: string;
  arrival_date: string;
  p_H: number;
  mu: number;
  sigma: number;
  sigma_source: "backtest" | "fallback";
  forecast_method: string;
  transient_share: number;
  month: number;
  month_name: string;
  /** First selectable arrival: the day after "today". */
  min_arrival_date: string;
  /** Last selectable arrival: data end + M1's 120-night horizon. */
  max_arrival_date: string | null;
}

export interface M2CurvePoint {
  rooms: number;
  breakeven: number;
}

/** Breakeven group rate by group size (read-only, not a logged run). */
export interface M2Curve {
  hotel: string;
  arrival_date: string;
  capacity: number;
  p_H: number;
  mu: number;
  sigma: number;
  nights: number;
  pickup_share: number;
  points: M2CurvePoint[];
}

export interface M3Offer {
  arrival: string;
  nights: number;
  rooms: number;
  room_type?: string;
  rate: number;
}

export interface M3OfferResult {
  offer: M3Offer;
  /** Put first: part of the best set of groups for the week. */
  accepted: boolean;
  /** Expected group revenue (rate x rooms really used x nights). */
  revenue: number;
  expected_rooms_used: number;
  pickup_share: number;
  /** Lowest rate worth taking this group, given the other chosen groups;
   *  null = it does not fit alongside them. */
  min_rate: number | null;
  fits_with_chosen: boolean;
}

export interface M3Night {
  date: string;
  /** What one more room is worth this night, given the chosen groups. */
  room_value: number;
  forecast_rooms: number;
  individual_rate: number;
  group_rooms: number;
  quiet: boolean;
}

export interface M3BidPrice {
  date: string;
  bid_price: number;
}

export interface M3Result {
  model_id: "M3";
  hotel: string;
  window: [string, string];
  /** Expected revenue of the week: chosen groups + individual guests. */
  optimal_revenue: number;
  group_revenue: number;
  individual_revenue: number;
  offers: M3OfferResult[];
  accepted_ids: number[];
  nights_detail: M3Night[];
  bid_prices: M3BidPrice[];
  capacity: number;
  forecast_method: string;
  /** The KPI fact_scenario_run logs (expected week revenue). */
  headline_kpi: number;
  warnings: string[];
}

export interface M3Params {
  hotel: string;
  start_date: string;
  end_date: string;
  offers: M3Offer[];
}

export interface M3ContextType {
  type: string;
  capacity: number;
}

export interface M3ContextNight {
  date: string;
  forecast_rooms: number;
  individual_rate: number;
}

export interface M3Context {
  hotel: string;
  start_date: string;
  end_date: string;
  capacity: number;
  room_types: M3ContextType[];
  nights: M3ContextNight[];
}

export interface M4Result {
  model_id: "M4";
  hotel: string;
  month: number;
  month_name: string;
  cutoff_days: number;
  showup_probability: number;
  showup_override_used: boolean;
  on_books: number;
  kept: number;
  capacity: number;
  adr: number;
  /** Cost of servicing a sold room per night (0 = not entered). */
  service_cost: number;
  /** The month in hotel terms, every night taken up to the limit, compared
   *  with taking exactly as many bookings as rooms. */
  month_effect: {
    days: number;
    extra_revenue: number;
    walk_nights: number;
    walked_guests: number;
    walk_fees: number;
  };
  walk_cost: number;
  critical_ratio: number;
  B_star: number;
  overbooking_level: number;
  /** True when no interior optimum exists below the scan bound — the
   *  returned B is the bound, not a true optimum. */
  hit_scan_bound: boolean;
  expected_profit: number;
  p_walk_at_least_one: number;
  expected_walks: number;
  mc: {
    reps: number;
    profit_mean: number;
    profit_ci95: [number, number];
    walk_prob: number;
    walk_mean: number;
  };
  /** The KPI fact_scenario_run logs (the booking limit B*). */
  headline_kpi: number;
  /** Reserved for future non-fatal notices (currently always empty). */
  warnings: string[];
}

export interface M4Params {
  hotel: string;
  month: number;
  /** The calendar year of the month planned (must be after today). */
  year?: number;
  cutoff?: number;
  showup_override?: number;
  walk_cost_multiple?: number;
  service_cost?: number;
}

export interface M5TornadoRow {
  parameter: string;
  low: number | null;
  high: number | null;
  base: number;
}

export interface M5SensitivityPoint {
  pct: number;
  adr: number | null;
  in_bracket: boolean;
}

export interface M5Sensitivity {
  elasticity: M5SensitivityPoint[];
  occupancy: M5SensitivityPoint[];
  baseline_adr: M5SensitivityPoint[];
  target: M5SensitivityPoint[];
}

export interface M5Scenario {
  key: "little" | "normal" | "strong";
  label: string;
  elasticity: number;
  reachable: boolean;
  required_adr?: number;
  adr_increase_pct?: number;
  occupancy?: number;
  /** The rise is well above any yearly rise the month has seen. */
  beyond_history?: boolean;
  reason?: string;
  message?: string;
}

/* M5 answers in two shapes: the goal-seeking solution when the target is
   reachable, and a structured reason (plain-language message) when no root
   is bracketed — the interface keeps the previous result in that case. */
interface M5Common {
  model_id: "M5";
  hotel: string;
  month: number;
  month_name: string;
  elasticity: number;
  baseline: { occ_0: number; ADR_0: number; RevPAR_0: number };
  target_revpar: number;
  target_uplift: number;
  baseline_basis: "last_year" | "pooled";
  /** The year the baseline month comes from (null when pooled). */
  baseline_year: number | null;
  /** The answer for each of the three guest price-sensitivity levels. */
  scenarios: M5Scenario[];
  reality_check: {
    highest_adr: number;
    highest_year: number;
    largest_yearly_rise_pct: number | null;
    yearly_rises_pct: number[];
  };
  /** The KPI fact_scenario_run logs (the required ADR; null when the
   *  target is unreachable). */
  headline_kpi: number | null;
  /** Reserved for future non-fatal notices (currently always empty). */
  warnings: string[];
}

export interface M5ReachableResult extends M5Common {
  reachable: true;
  required_adr: number;
  adr_increase_pct: number;
  occupancy_at_required_adr: number;
  tornado: M5TornadoRow[];
  sensitivity: M5Sensitivity;
}

export interface M5UnreachableResult extends M5Common {
  reachable: false;
  reason: string;
  message: string;
}

export type M5Result = M5ReachableResult | M5UnreachableResult;

export interface M5Params {
  hotel: string;
  month: number;
  year?: number;
  elasticity?: number;
  /** The hotel's own three levels (little, normal, strong), when it changed them. */
  sensitivities?: number[];
  target_uplift?: number;
  baseline?: "last_year" | "pooled";
}

export interface BacktestMetric {
  method: string;
  MAE: number;
  RMSE: number;
  WAPE: number;
  sigma_pooled: number;
}

export interface BacktestResponse {
  hotel?: string;
  n_cutoffs?: number;
  metrics?: BacktestMetric[];
  winner?: string;
}

export interface RunRecord {
  run_id: number | null;
  model_id: string;
  scenario_name: string | null;
  run_at: string;
  params: Record<string, unknown>;
  headline_kpi: number | null;
  result_keys: string[];
  /** Version of the model code that ran (null for the oldest runs). */
  model_version?: string | null;
}

export interface ModelCatalogEntry {
  model_id: string;
  name: string;
  purpose: string;
  model_group: string;
  classification: string;
  assumptions: string;
  limitations: string;
  method: string;
  version: string;
  runs: number;
  last_run: string | null;
  how_it_works: string[];
  plain_assumptions: string[];
  plain_limits: string;
}

export interface MbmsTraceStep {
  step: string;
  status: "ok" | "failed";
  detail: string;
  ms: number;
  data: Record<string, unknown>;
}

export interface MbmsTrace {
  ok: boolean;
  steps: MbmsTraceStep[];
  headline_kpi: number | null;
  error: string | null;
}

/* ── OLAP Explorer (star-schema operations) ─────────────────── */

export type RollupLevel = "day" | "month" | "quarter" | "year";
export type OlapMeasure = "revenue" | "nights" | "adr" | "revpar";

export interface RollupRow {
  period: string;
  value: number | null;
}

export interface RollupResponse {
  hotel: string;
  level: RollupLevel;
  measure: OlapMeasure;
  /** Echo of the applied filters; null means "all". */
  segments?: string[] | null;
  room_types?: string[] | null;
  available_segments?: string[];
  available_room_types?: string[];
  rows: RollupRow[];
}

export interface DrilldownRow {
  segment: string;
  room_nights: number;
  revenue: number;
  adr: number | null;
}

export interface DrilldownResponse {
  hotel: string;
  month: string | null;
  months: string[];
  rows: DrilldownRow[];
}

export interface SliceRow {
  month: string;
  room_nights: number;
  revenue: number;
  adr: number | null;
}

export interface SliceResponse {
  hotel: string;
  segment: string | null;
  available_segments: string[];
  measure: OlapMeasure;
  rows: SliceRow[];
  slice_total_nights: number;
  slice_total_revenue: number;
  property_total_nights: number;
}

export interface DiceCell {
  room_type: string;
  month: number;
  revenue: number;
  room_nights: number;
}

export interface DiceResponse {
  hotel: string;
  year: number | null;
  available_years: number[];
  months: number[];
  room_types: string[];
  cells: DiceCell[];
  row_totals: Record<string, number>;
  col_totals: Record<string, number>;
  grand_total: number;
}

export interface CubeRow {
  hotel: string;
  month: number;
  year: number;
  room_nights: number;
  revenue: number;
}

export interface CubeResponse {
  rows: CubeRow[];
}

export interface ComingNight {
  date: string;
  days_ahead: number;
  rooms_expected: number;
  limit: number;
  over: number;
  level: "busy" | "normal" | "quiet";
}

export interface ComingNights {
  hotel: string;
  capacity: number;
  today: string;
  nights: ComingNight[];
}

/* ── Overview: last month, coming weeks, months ahead ─────────── */
export interface MonthKpi {
  revenue: number;
  adr: number;
  occupancy_pct: number;
  revpar: number;
}
export interface MonthAhead {
  month: string;
  last_year: MonthKpi | null;
  group_pct: number | null;
  arrive_per_100: number;
  full_nights_last_year: number;
  days: number;
}
export interface OverviewData {
  hotel: string;
  today: string;
  last_month: { month: string; now: MonthKpi | null; year_before: MonthKpi | null };
  by_month: { month: number; this_year: number | null; last_year: number | null }[];
  coming: {
    nights: number;
    full: number;
    busy: number;
    quiet: number;
    first_full: string | null;
    strip: { date: string; level: "busy" | "normal" | "quiet"; rooms: number }[];
    capacity: number;
  };
  months_ahead: MonthAhead[];
}
export interface ArrivalsCheck {
  from: string;
  to: string;
  recent_per_100: number | null;
  year_before_per_100: number | null;
  used_per_100: number;
  limit: number;
  shifted: boolean;
  limit_if_shift_holds: number;
}

/* ── Saved work ───────────────────────────────────────────────── */
export interface GroupRequest {
  id: number;
  hotel: string;
  name: string;
  arrival: string;
  nights: number;
  rooms: number;
  rate: number;
  room_type: string;
  saved_by: string | null;
  note: string | null;
  saved_at: string;
}
export interface SavedDecision {
  id: number;
  hotel: string;
  screen: string;
  summary: string;
  details: Record<string, unknown>;
  saved_by: string | null;
  saved_at: string;
}
