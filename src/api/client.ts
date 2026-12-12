export type ApiError = {
  status: number;
  code: string;
  message: string;
  requestId?: string;
  retryAfterSeconds?: number;
};

export type ApiResult<T> =
  | { ok: true; data: T; quotaRemaining: number | null }
  | { ok: false; error: ApiError };

export type QueryParams = Record<string, string | number | boolean | undefined>;

function toQueryString(params: QueryParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

function numberHeader(response: Response, name: string): number | null {
  const raw = response.headers.get(name);
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

const NOT_JSON = Symbol("not-json");

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return NOT_JSON;
  }
}

function stringField(body: unknown, key: string): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "string" ? value : undefined;
}

function toApiError(response: Response, body: unknown): ApiError {
  const error: ApiError = {
    status: response.status,
    code: stringField(body, "error") ?? `http_${response.status}`,
    message: stringField(body, "message") ?? (response.statusText || "Request failed"),
  };
  const requestId = stringField(body, "request_id");
  if (requestId) error.requestId = requestId;
  const retryAfter = numberHeader(response, "Retry-After");
  if (retryAfter !== null) error.retryAfterSeconds = retryAfter;
  return error;
}

export function createApiClient(fetchFn: typeof fetch, basePath = "/api") {
  async function send<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
    let response: Response;
    try {
      response = await (init ? fetchFn(url, init) : fetchFn(url));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Network request failed";
      return { ok: false, error: { status: 0, code: "network_error", message } };
    }
    const body = await readJson(response);
    if (!response.ok) return { ok: false, error: toApiError(response, body) };
    if (body === NOT_JSON) {
      return { ok: false, error: { status: response.status, code: "invalid_response", message: "The API answered with something that is not JSON" } };
    }
    return { ok: true, data: body as T, quotaRemaining: numberHeader(response, "X-Quota-Remaining") };
  }

  return {
    get: <T>(path: string, params: QueryParams = {}) => send<T>(`${basePath}${path}${toQueryString(params)}`),
    post: <T>(path: string, body: unknown) =>
      send<T>(`${basePath}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
