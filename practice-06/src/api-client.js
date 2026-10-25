export class ApiError extends Error {
  constructor(message, {
    kind,
    status = null,
    code = null,
    details = null,
    url = null,
    cause,
  } = {}) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.code = code;
    this.details = details;
    this.url = url;
  }
}

function plainObject(value) {
  return value !== null && typeof value === "object"
    && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

function normalizeBase(baseUrl) {
  if (typeof baseUrl !== "string") throw new TypeError("baseUrl должен быть строкой.");
  let url;
  try { url = new URL(baseUrl); } catch { throw new TypeError("Нужен абсолютный baseUrl."); }
  if (!["http:", "https:"].includes(url.protocol) || url.search || url.hash) {
    throw new TypeError("Нужен HTTP(S) baseUrl без query и hash.");
  }
  return url.href.replace(/\/+$/, "");
}

export function buildUrl(baseUrl, path, query = {}) {
  const base = normalizeBase(baseUrl);
  if (typeof path !== "string" || !path.trim() || /^[a-z][a-z\d+.-]*:/i.test(path)
      || path.startsWith("//") || /[?#\\]/.test(path)) {
    throw new TypeError("path должен быть непустым относительным путём.");
  }
  if (!plainObject(query)) throw new TypeError("query должен быть обычным объектом.");
  const url = new URL(`${base}/${path.replace(/^\/+|\/+$/g, "")}`);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }
  return url.href;
}

function validateTimeout(value) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 2147483647) {
    throw new TypeError("timeoutMs должен быть положительным целым до 2147483647.");
  }
}

export function createApiClient({ baseUrl, fetchFn = globalThis.fetch, timeoutMs = 3000 } = {}) {
  const normalizedBase = normalizeBase(baseUrl);
  if (typeof fetchFn !== "function") throw new TypeError("fetchFn должен быть функцией.");
  validateTimeout(timeoutMs);

  async function requestJson(path, { method = "GET", query = {}, body, signal, timeoutMs: limit = timeoutMs } = {}) {
    if (typeof method !== "string") throw new TypeError("method должен быть строкой.");
    method = method.toUpperCase();
    if (!["GET", "POST", "PATCH", "DELETE"].includes(method)) throw new TypeError("Недопустимый HTTP-метод.");
    if (method === "GET" && body !== undefined) throw new TypeError("GET не поддерживает body.");
    const headers = { Accept: "application/json" };
    let jsonBody;
    if (body !== undefined) {
      jsonBody = JSON.stringify(body);
      if (jsonBody === undefined) throw new TypeError("Тело не представимо в JSON.");
      headers["Content-Type"] = "application/json";
    }
    const url = buildUrl(normalizedBase, path, query);
    validateTimeout(limit);
    if (signal !== undefined && !(signal instanceof AbortSignal)) {
      throw new TypeError("signal должен быть AbortSignal.");
    }
    const controller = new AbortController();
    let abortKind = null;
    const abort = (kind, reason) => {
      if (!controller.signal.aborted) {
        abortKind = kind;
        controller.abort(reason);
      }
    };
    const onAbort = () => abort("aborted", signal.reason);
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
    const timer = setTimeout(() => abort("timeout", new DOMException("Timeout", "TimeoutError")), limit);
    const transportError = (cause) => new ApiError(
      abortKind === "timeout" ? "Превышено время ожидания запроса."
        : abortKind === "aborted" ? "Запрос отменён." : "Не удалось получить ответ сервера.",
      { kind: abortKind ?? "network", cause, url },
    );
    const checkAbort = () => {
      if (controller.signal.aborted) throw transportError(controller.signal.reason);
    };
    try {
      checkAbort();
      let response;
      try {
        response = await fetchFn(url, {
          method, headers, ...(body !== undefined ? { body: jsonBody } : {}), signal: controller.signal,
        });
      } catch (cause) { throw transportError(cause); }
      checkAbort();
      if (!(response instanceof Response)) {
        throw new ApiError("Ожидался Response.", { kind: "invalid-response", url });
      }
      const isJson = /^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? "");
      if (!response.ok) {
        // Ошибка HTTP имеет приоритет над форматом её тела.
        let payload;
        if (isJson) {
          try { payload = await response.json(); }
          catch { checkAbort(); }
        }
        checkAbort();
        const error = payload?.error;
        throw new ApiError(typeof error?.message === "string" ? error.message : `HTTP ${response.status}`, {
          kind: "http", status: response.status,
          code: typeof error?.code === "string" ? error.code : null,
          details: error?.details ?? null, url,
        });
      }
      if (response.status === 204) return null;
      if (!isJson) throw new ApiError("Ожидался Content-Type application/json.", { kind: "invalid-response", url });
      try {
        const payload = await response.json();
        checkAbort();
        return payload;
      } catch (cause) {
        checkAbort();
        throw new ApiError("Не удалось разобрать JSON.", { kind: "invalid-response", cause, url });
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
  return { requestJson };
}
