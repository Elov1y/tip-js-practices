import { ApiError } from "./api-client.js";
import { validateTaskDraft } from "./form-validation.js";

export function messageForError(error) {
  if (!(error instanceof ApiError)) return "Не удалось выполнить операцию.";
  if (error.kind === "timeout") return "Сервер не ответил вовремя. Попробуйте ещё раз.";
  if (error.kind === "network") return "Нет соединения с учебным API. Проверьте, запущен ли npm start.";
  if (error.kind === "invalid-response") return "Сервер вернул ответ неожиданного формата.";
  if (error.kind === "http" && error.status === 404) return "Запись уже отсутствует на сервере. Обновите список.";
  if (error.kind === "http") return error.message || `Сервер вернул ошибку ${error.status}.`;
  return "Не удалось выполнить операцию.";
}

// Контроллер работает с данными и адаптером view, без доступа к DOM.
export function createAppController({ api, view, validateDraft = validateTaskDraft } = {}) {
  const apiMethods = ["loadInitialData", "getTasks", "createTask", "updateTask", "setTaskCompleted", "deleteTask", "resetDemoData"];
  const viewMethods = ["setListState", "setTasks", "setCategories", "setTotal", "setFormTask", "showFormErrors", "setMutationPending", "notify"];
  if (!api || !view || apiMethods.some((key) => typeof api[key] !== "function")
      || viewMethods.some((key) => typeof view[key] !== "function") || typeof validateDraft !== "function") {
    throw new TypeError("Нужны API, view и функция проверки формы.");
  }
  let tasks = [];
  let categories = [];
  let filters = {};
  let editingId = null;
  let categoriesLoaded = false;
  let activeLoad = null;
  let sequence = 0;
  let mutationPending = false;
  let destroyed = false;

  async function loadCurrentTasks() {
    if (destroyed) return;
    activeLoad?.abort();
    const controller = new AbortController();
    activeLoad = controller;
    const current = ++sequence;
    const requestFilters = { ...filters };
    const initial = !categoriesLoaded;
    view.setListState("loading");
    try {
      const result = initial
        ? await api.loadInitialData(requestFilters, { signal: controller.signal })
        : await api.getTasks(requestFilters, { signal: controller.signal });
      // Номер защищает и от источника, который не успел отреагировать на abort.
      if (destroyed || current !== sequence || controller.signal.aborted) return;
      if (initial) {
        categories = result.categories;
        categoriesLoaded = true;
        view.setCategories(categories);
      }
      tasks = result.tasks;
      view.setTasks(tasks, categories);
      view.setTotal(result.meta.total);
      view.setListState(tasks.length ? "ready" : "empty");
      if (mutationPending) view.setMutationPending(true);
    } catch (error) {
      if (destroyed || current !== sequence || controller.signal.aborted || error.kind === "aborted") return;
      view.setListState("error", messageForError(error));
    } finally {
      if (current === sequence) activeLoad = null;
    }
  }

  function cancelEdit() {
    if (destroyed) return;
    editingId = null;
    view.setFormTask(null);
    view.showFormErrors({});
  }

  async function mutate(action, message, clearForm = false) {
    if (destroyed || mutationPending) return;
    mutationPending = true;
    view.setMutationPending(true);
    try {
      await action();
      if (destroyed) return;
      if (clearForm) cancelEdit();
      view.notify(message, "success");
      await loadCurrentTasks();
    } catch (error) {
      if (destroyed || error.kind === "aborted") return;
      if (error instanceof ApiError && error.code === "VALIDATION_ERROR" && error.details) {
        view.showFormErrors(error.details);
      }
      view.notify(messageForError(error), "error");
    } finally {
      mutationPending = false;
      if (!destroyed) view.setMutationPending(false);
    }
  }

  return {
    start(initialFilters = {}) {
      filters = { ...initialFilters };
      return loadCurrentTasks();
    },
    applyFilters(nextFilters = {}) {
      filters = { ...nextFilters };
      return loadCurrentTasks();
    },
    refresh: loadCurrentTasks,
    async submit(draft) {
      if (destroyed || mutationPending) return;
      const result = validateDraft(draft, categories);
      view.showFormErrors(result.errors);
      if (!result.valid) return;
      const id = editingId;
      return mutate(() => id === null ? api.createTask(result.value) : api.updateTask(id, result.value),
        id === null ? "Задача создана." : "Изменения сохранены.", true);
    },
    beginEdit(id) {
      if (destroyed || mutationPending) return;
      const task = tasks.find((item) => item.id === id);
      if (!task) return;
      editingId = id;
      view.showFormErrors({});
      view.setFormTask(task);
    },
    cancelEdit,
    async toggleTask(id) {
      const task = tasks.find((item) => item.id === id);
      if (!task) return;
      return mutate(() => api.setTaskCompleted(id, !task.completed), "Статус задачи изменён.");
    },
    async deleteTask(id) {
      if (!tasks.some((item) => item.id === id)) return;
      return mutate(() => api.deleteTask(id), "Задача удалена.", editingId === id);
    },
    resetData() {
      return mutate(() => api.resetDemoData(), "Исходные данные восстановлены.", true);
    },
    destroy() {
      destroyed = true;
      ++sequence;
      activeLoad?.abort();
      activeLoad = null;
    },
  };
}
