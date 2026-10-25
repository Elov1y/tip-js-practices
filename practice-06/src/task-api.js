import { ApiError } from "./api-client.js";

const ALLOWED_PRIORITIES = new Set(["low", "medium", "high"]);
const ALLOWED_FILTERS = new Set(["completed", "priority", "categoryId", "q"]);

function invalidResponse(message) {
  return new ApiError(message, { kind: "invalid-response" });
}

function isPositiveSafeInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

export function isTask(value) {
  return Boolean(
    value
    && typeof value === "object"
    && isPositiveSafeInteger(value.id)
    && typeof value.title === "string"
    && value.title.trim().length >= 1
    && value.title.trim().length <= 100
    && typeof value.completed === "boolean"
    && ALLOWED_PRIORITIES.has(value.priority)
    && isPositiveSafeInteger(value.categoryId),
  );
}

export function isCategory(value) {
  return Boolean(
    value
    && typeof value === "object"
    && isPositiveSafeInteger(value.id)
    && typeof value.name === "string"
    && value.name.trim().length >= 1
    && value.name.trim().length <= 100,
  );
}

// client — объект, созданный createApiClient.
// Контракт результата:
// getTasks(filters) -> Promise<{ tasks, meta }>
// getTaskById(id) -> Promise<task>
// getCategories() -> Promise<category[]>
// loadInitialData(filters) -> Promise<{ tasks, categories, meta }>
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeFilters(filters) {
  if (!isRecord(filters) || ![Object.prototype, null].includes(Object.getPrototypeOf(filters))) {
    throw new TypeError("filters должен быть обычным объектом.");
  }
  const query = {};
  for (const [key, value] of Object.entries(filters)) {
    if (!ALLOWED_FILTERS.has(key)) throw new TypeError(`Неизвестный фильтр: ${key}.`);
    if (key === "completed" && typeof value !== "boolean") throw new TypeError("completed должен быть boolean.");
    if (key === "priority" && !ALLOWED_PRIORITIES.has(value)) throw new TypeError("Недопустимый priority.");
    if (key === "categoryId" && !isPositiveSafeInteger(value)) throw new TypeError("Недопустимый categoryId.");
    if (key === "q") {
      if (typeof value !== "string" || value.trim().length > 100) throw new TypeError("q должен быть строкой до 100 символов.");
      query.q = value.trim();
    } else query[key] = value;
  }
  return query;
}

function validateCollection(payload, predicate) {
  if (!isRecord(payload) || !Array.isArray(payload.data) || !payload.data.every(predicate)
      || new Set(payload.data.map((item) => item.id)).size !== payload.data.length
      || !isRecord(payload.meta) || payload.meta.total !== payload.data.length) {
    throw invalidResponse("Неверная схема коллекции или meta.total.");
  }
}

export function createTaskApi(client) {
  if (!client || typeof client.requestJson !== "function") throw new TypeError("Нужен client.requestJson.");
  async function getTasks(filters = {}, options = {}) {
    const query = normalizeFilters(filters);
    const payload = await client.requestJson("/tasks", { ...options, query });
    validateCollection(payload, isTask);
    if (!isRecord(payload.meta.filters)) throw invalidResponse("Отсутствует meta.filters.");
    return { tasks: payload.data, meta: payload.meta };
  }
  async function getTaskById(id, options = {}) {
    if (!isPositiveSafeInteger(id)) throw new TypeError("id должен быть положительным безопасным целым.");
    const payload = await client.requestJson(`/tasks/${id}`, options);
    if (!isTask(payload?.data) || payload.data.id !== id) throw invalidResponse("Неверная схема или id задачи.");
    return payload.data;
  }
  async function getCategories(options = {}) {
    const payload = await client.requestJson("/categories", options);
    validateCollection(payload, isCategory);
    return payload.data;
  }
  async function loadInitialData(filters = {}, options = {}) {
    const [{ tasks, meta }, categories] = await Promise.all([getTasks(filters, options), getCategories(options)]);
    return { tasks, categories, meta };
  }
  function taskPath(id) {
    if (!isPositiveSafeInteger(id)) throw new TypeError("id должен быть положительным безопасным целым.");
    return `/tasks/${id}`;
  }
  async function createTask(draft, options = {}) {
    const payload = await client.requestJson("/tasks", { ...options, method: "POST", body: draft });
    if (!isTask(payload?.data)) throw invalidResponse("Неверная схема созданной задачи.");
    return payload.data;
  }
  async function updateTask(id, changes, options = {}) {
    const payload = await client.requestJson(taskPath(id), { ...options, method: "PATCH", body: changes });
    if (!isTask(payload?.data) || payload.data.id !== id) throw invalidResponse("Неверная схема или id обновлённой задачи.");
    return payload.data;
  }
  async function setTaskCompleted(id, completed, options = {}) {
    if (typeof completed !== "boolean") throw new TypeError("completed должен быть boolean.");
    return updateTask(id, { completed }, options);
  }
  async function deleteTask(id, options = {}) {
    const payload = await client.requestJson(taskPath(id), { ...options, method: "DELETE" });
    if (payload !== null) throw invalidResponse("После удаления ожидался пустой ответ 204.");
    return null;
  }
  async function resetDemoData(options = {}) {
    const payload = await client.requestJson("/debug/reset", { ...options, method: "POST" });
    if (payload?.data?.reset !== true || !Number.isSafeInteger(payload.data.total) || payload.data.total < 0) {
      throw invalidResponse("Неверное подтверждение восстановления данных.");
    }
    return payload.data;
  }
  return { getTasks, getTaskById, getCategories, loadInitialData,
    createTask, updateTask, setTaskCompleted, deleteTask, resetDemoData };
}
