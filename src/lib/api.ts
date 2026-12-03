/**
 * Typed client for the Hotel RM DSS FastAPI backend (default: localhost:8000).
 * Override with NEXT_PUBLIC_API_BASE_URL if the backend lives elsewhere.
 */
import type {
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
  M2Defaults,
  M2Params,
  M2Result,
  M3Params,
  M3Result,
  M3Context,
  M3LatestPlan,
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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      cache: "no-store",
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError(
      `Cannot reach the API at ${API_BASE}. Make sure the FastAPI backend is running.`,
    );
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
    throw new ApiError(
      detail || `Request failed (${response.status} ${response.statusText}).`,
      response.status,
    );
  }

  return (await response.json()) as T;
}

export function fetchHealth(): Promise<{ status: string; models: number }> {
  return request<{ status: string; models: number }>("/api/health");
}

export function fetchHotels(): Promise<Hotel[]> {
  return request<Hotel[]>("/api/hotels");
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

export function fetchRuns(
  modelId?: string,
  limit = 50,
  includeTests = false,
): Promise<RunRecord[]> {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (modelId) qs.set("model_id", modelId);
  if (includeTests) qs.set("include_tests", "true");
  return request<RunRecord[]>(`/api/runs?${qs.toString()}`);
}

export function fetchModelCatalog(): Promise<ModelCatalogEntry[]> {
  return request<ModelCatalogEntry[]>("/api/models");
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

/** The last logged M3 plan, or null when no plan exists for the hotel. */
export function fetchM3Latest(hotel: string): Promise<M3LatestPlan | null> {
  return request<M3LatestPlan>(
    `/api/m3/latest/${encodeURIComponent(hotel)}`,
  ).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  });
}

export function runM4(params: M4Params): Promise<M4Result> {
  return runModel<M4Params, M4Result>("M4", params);
}

export function runM5(params: M5Params): Promise<M5Result> {
  return runModel<M5Params, M5Result>("M5", params);
}
