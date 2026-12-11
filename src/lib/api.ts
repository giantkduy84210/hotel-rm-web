/**
 * Typed client for the Hotel RM DSS FastAPI backend (default: localhost:8000).
 * Override with NEXT_PUBLIC_API_BASE_URL if the backend lives elsewhere.
 */
import type {
  ArrivalsCheck,
  GroupRequest,
  SavedDecision,
  OverviewData,
  ComingNights,
  BacktestResponse,
  CubeResponse,
  DashboardData,
  DayOfWeekResponse,
  DiceResponse,
  DrilldownResponse,
  GroupTransientResponse,
  Hotel,
  LeadTimeResponse,
  M1Params,
  M1Result,
  M2Curve,
  M2Defaults,
  M2Params,
  M2Result,
  M3Params,
  M3Result,
  M3Context,
  M4Params,
  M4Result,
  M5Params,
  M5Result,
  ModelCatalogEntry,
  MonthlySummaryResponse,
  OlapMeasure,
  RollupLevel,
  RollupResponse,
  RunRecord,
  ShowupResponse,
  SliceResponse,
} from "@/lib/types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Server messages are shown to hotel staff: keep the plain sentences the
 *  server writes for them, replace anything technical with a plain one. */
function staffMessage(detail: string, status: number): string {
  const d = detail.replace(/^\[M\d\]\s*/, "").trim();
  const plain = /^[A-Z]/.test(d) && !/[_[\]{}<>]|\b(null|None|NaN|traceback|error:)/i.test(d);
  if (plain) return d;
  if (status === 422 || status === 400) return "Some of the details are not valid. Check them and try again.";
  return "No answer for this choice right now. Try another date or month.";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      cache: "no-store",
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError("Cannot connect right now. Check the connection and try again.");
  }

  if (!response.ok) {
    let detail = "";
    try {
      const body: unknown = await response.json();
      if (body && typeof body === "object" && "detail" in body) {
        detail = String((body as { detail: unknown }).detail);
      }
    } catch {
      // response body was not JSON; fall through to generic message
    }
    throw new ApiError(staffMessage(detail, response.status), response.status);
  }

  return (await response.json()) as T;
}

export function fetchHealth(): Promise<{ status: string; models: number }> {
  return request<{ status: string; models: number }>("/api/health");
}

export function fetchHotels(): Promise<Hotel[]> {
  return request<Hotel[]>("/api/hotels");
}

export function fetchOverview(hotel: string, fullFrom = 95): Promise<OverviewData> {
  return request<OverviewData>(`/api/overview/${hotel}?full_from=${fullFrom}`);
}

export function fetchArrivalsCheck(hotel: string, month: number, walkCostMultiple = 1.5): Promise<ArrivalsCheck> {
  return request<ArrivalsCheck>(`/api/arrivals-check/${hotel}?month=${month}&walk_cost_multiple=${walkCostMultiple}`);
}

export function fetchRequests(hotel: string): Promise<{ requests: GroupRequest[] }> {
  return request(`/api/requests/${hotel}`);
}

export function saveRequest(r: Omit<GroupRequest, "id" | "saved_at" | "note"> & { note?: string }): Promise<GroupRequest> {
  return request<GroupRequest>("/api/requests", { method: "POST", body: JSON.stringify(r) });
}

export function deleteRequest(id: number): Promise<{ deleted: number }> {
  return request(`/api/requests/${id}`, { method: "DELETE" });
}

export function fetchDecisions(hotel: string, limit = 20): Promise<{ decisions: SavedDecision[] }> {
  return request(`/api/decisions/${hotel}?limit=${limit}`);
}

export function deleteDecision(id: number): Promise<{ deleted: number }> {
  return request(`/api/decisions/${id}`, { method: "DELETE" });
}

export function saveDecision(d: Omit<SavedDecision, "id" | "saved_at">): Promise<SavedDecision> {
  return request<SavedDecision>("/api/decisions", { method: "POST", body: JSON.stringify(d) });
}

export function fetchComingNights(hotel: string, days = 14, walkCostMultiple = 1.5): Promise<ComingNights> {
  return request<ComingNights>(`/api/nights/${hotel}?days=${days}&walk_cost_multiple=${walkCostMultiple}`);
}

export function fetchDashboard(
  hotel: string,
  window?: "ytd" | "month",
): Promise<DashboardData> {
  const qs = window ? `?window=${window}` : "";
  return request<DashboardData>(
    `/api/dashboard/${encodeURIComponent(hotel)}${qs}`,
  );
}

/* ── OLAP Explorer endpoints ─────────────────────────────────── */

export function fetchOlapRollup(
  hotel: string,
  level: RollupLevel,
  measure: OlapMeasure,
  segments?: string[] | null,
  roomTypes?: string[] | null,
): Promise<RollupResponse> {
  const qs = new URLSearchParams({ level, measure });
  if (segments != null) qs.set("segments", segments.join(","));
  if (roomTypes != null) qs.set("room_types", roomTypes.join(","));
  return request<RollupResponse>(
    `/api/olap/${encodeURIComponent(hotel)}/rollup?${qs.toString()}`,
  );
}

export function fetchOlapDrilldown(
  hotel: string,
  month?: string,
): Promise<DrilldownResponse> {
  const suffix = month
    ? `?${new URLSearchParams({ month }).toString()}`
    : "";
  return request<DrilldownResponse>(
    `/api/olap/${encodeURIComponent(hotel)}/drilldown${suffix}`,
  );
}

export function fetchOlapSlice(
  hotel: string,
  segment?: string,
  measure: OlapMeasure = "revenue",
): Promise<SliceResponse> {
  const qs = new URLSearchParams({ measure });
  if (segment) qs.set("segment", segment);
  return request<SliceResponse>(
    `/api/olap/${encodeURIComponent(hotel)}/slice?${qs.toString()}`,
  );
}

export function fetchOlapDice(
  hotel: string,
  year?: number,
): Promise<DiceResponse> {
  const suffix = year != null ? `?${new URLSearchParams({ year: String(year) }).toString()}` : "";
  return request<DiceResponse>(
    `/api/olap/${encodeURIComponent(hotel)}/dice${suffix}`,
  );
}

export function fetchOlapCube(): Promise<CubeResponse> {
  return request<CubeResponse>("/api/olap/cube");
}

export function fetchBacktest(hotel: string): Promise<BacktestResponse> {
  return request<BacktestResponse>(`/api/backtest/${encodeURIComponent(hotel)}`);
}

export function fetchDayOfWeek(
  hotel: string,
  year?: number,
): Promise<DayOfWeekResponse> {
  const qs = year != null ? `?year=${year}` : "";
  return request<DayOfWeekResponse>(
    `/api/dashboard/${encodeURIComponent(hotel)}/day-of-week${qs}`,
  );
}

export function fetchGroupVsTransient(
  hotel: string,
): Promise<GroupTransientResponse> {
  return request<GroupTransientResponse>(
    `/api/dashboard/${encodeURIComponent(hotel)}/group-vs-transient`,
  );
}

export function fetchLeadTimes(hotel: string): Promise<LeadTimeResponse> {
  return request<LeadTimeResponse>(
    `/api/dashboard/${encodeURIComponent(hotel)}/lead-times`,
  );
}

export function fetchShowupRates(
  hotel: string,
  cutoff = 7,
): Promise<ShowupResponse> {
  const qs = new URLSearchParams({ cutoff: String(cutoff) });
  return request<ShowupResponse>(
    `/api/dashboard/${encodeURIComponent(hotel)}/showup-rates?${qs.toString()}`,
  );
}

export function fetchMonthlySummary(hotel: string): Promise<MonthlySummaryResponse> {
  return request<MonthlySummaryResponse>(
    `/api/dashboard/${encodeURIComponent(hotel)}/monthly-summary`,
  );
}

export interface RunQuery {
  modelId?: string;
  limit?: number;
  offset?: number;
  includeTests?: boolean;
  source?: "all" | "mine" | "scenarios" | "probes";
  sort?: "newest" | "oldest" | "kpi_desc" | "kpi_asc";
  q?: string;
}

function runQueryString(o: RunQuery, paged: boolean): string {
  const qs = new URLSearchParams();
  if (o.modelId) qs.set("model_id", o.modelId);
  if (o.includeTests) qs.set("include_tests", "true");
  if (o.source && o.source !== "all") qs.set("source", o.source);
  if (o.q) qs.set("q", o.q);
  if (paged) {
    qs.set("limit", String(o.limit ?? 50));
    qs.set("offset", String(o.offset ?? 0));
    qs.set("sort", o.sort ?? "newest");
  }
  return qs.toString();
}

export async function fetchRuns(
  o: RunQuery,
): Promise<{ runs: RunRecord[]; total: number }> {
  const [runs, count] = await Promise.all([
    request<RunRecord[]>(`/api/runs?${runQueryString(o, true)}`),
    request<{ total: number }>(`/api/runs/count?${runQueryString(o, false)}`),
  ]);
  return { runs, total: count.total };
}

export async function traceMbmsRun(
  modelId: string,
  params: Record<string, unknown>,
): Promise<import("@/lib/types").MbmsTrace> {
  const res = await fetch(`${API_BASE}/api/mbms/trace/${modelId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ params }),
  });
  if (!res.ok) throw new Error(`Trace failed (${res.status})`);
  return res.json();
}

export function fetchModelCatalog(): Promise<ModelCatalogEntry[]> {
  return request<ModelCatalogEntry[]>("/api/models");
}

export interface ModelVersion {
  model_id: string;
  version: string;
  released: string;
  change: string;
}

/** Every released version of every model, oldest first. */
export function fetchModelHistory(): Promise<ModelVersion[]> {
  return request<{ rows: ModelVersion[] }>("/api/models/history").then((d) => d.rows);
}

async function runModel<TParams, TResult>(
  modelId: string,
  params: TParams,
): Promise<TResult> {
  try {
    return await request<TResult>(`/api/run/${modelId}`, {
      method: "POST",
      body: JSON.stringify({ params }),
    });
  } catch (error) {
    /* A server-side model failure is not an offline backend: give the user
       an actionable message and keep the technical detail in the API layer. */
    if (
      error instanceof ApiError &&
      error.status != null &&
      error.status >= 500
    ) {
      throw new ApiError("The model run failed — try again.", error.status);
    }
    throw error;
  }
}

export function runM1(params: M1Params): Promise<M1Result> {
  return runModel<M1Params, M1Result>("M1", params);
}

export function fetchM2Defaults(
  hotel: string,
  date: string,
): Promise<M2Defaults> {
  const qs = new URLSearchParams({ date });
  return request<M2Defaults>(
    `/api/m2/defaults/${encodeURIComponent(hotel)}?${qs.toString()}`,
  );
}

export function fetchM2Curve(
  hotel: string,
  date: string,
  pH?: number,
  nights = 1,
): Promise<M2Curve> {
  const qs = new URLSearchParams({ date, nights: String(nights) });
  if (pH != null) qs.set("p_H", String(pH));
  return request<M2Curve>(
    `/api/m2/curve/${encodeURIComponent(hotel)}?${qs.toString()}`,
  );
}

export function runM2(params: M2Params): Promise<M2Result> {
  return runModel<M2Params, M2Result>("M2", params);
}

export function fetchM3Context(
  hotel: string,
  start: string,
  end: string,
): Promise<M3Context> {
  const qs = new URLSearchParams({ start, end });
  return request<M3Context>(
    `/api/m3/context/${encodeURIComponent(hotel)}?${qs.toString()}`,
  );
}

export function runM3(params: M3Params): Promise<M3Result> {
  return runModel<M3Params, M3Result>("M3", params);
}

export function runM4(params: M4Params): Promise<M4Result> {
  return runModel<M4Params, M4Result>("M4", params);
}

export function runM5(params: M5Params): Promise<M5Result> {
  return runModel<M5Params, M5Result>("M5", params);
}
