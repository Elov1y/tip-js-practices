import { demoTasks, variantTasks, variantNumber } from "./data.js";
import {
  addTask,
  findTaskById,
  removeTask,
  setTaskCompleted,
  updateTask,
} from "./task-service.js";
import { getVisibleTasks } from "./task-selectors.js";
import { renderEmptyState, renderSummary, renderTaskList } from "./task-view.js";
import { validateTaskDraft } from "./form-validation.js";
import { loadTasks, removeSavedTasks, saveTasks } from "./task-storage.js";

const elements = {
  list: document.querySelector("#task-list"),
  filters: document.querySelector("#task-filters"),
  summary: document.querySelector("#task-summary"),
  empty: document.querySelector("#empty-message"),
  message: document.querySelector("#operation-message"),
  datasetLabel: document.querySelector("#dataset-label"),
  storageStatus: document.querySelector("#storage-status"),
  form: document.querySelector("#task-form"),
  formHeading: document.querySelector("#form-heading"),
  formMode: document.querySelector("#form-mode"),
  formMessage: document.querySelector("#form-message"),
  idInput: document.querySelector("#task-id"),
  titleInput: document.querySelector("#task-title"),
  priorityInput: document.querySelector("#task-priority"),
  submitButton: document.querySelector("#form-submit"),
  cancelButton: document.querySelector("#cancel-edit"),
  resetButton: document.querySelector("#reset-data"),
};

const params = new URLSearchParams(window.location.search);
const isVariant = params.get("dataset") === "variant";
const isCheckRun = params.get("mode") === "check";
const initialTasks = isVariant ? variantTasks : demoTasks;
const datasetName = isVariant ? "variant" : "demo";
const storageKey = isCheckRun
  ? `tip-js-practice-04:checks:${datasetName}`
  : `tip-js-practice-04:${datasetName}`;

// Обращение к window.localStorage тоже может вызвать исключение.
// Обёртка откладывает обращение до вызова внутри try/catch модуля хранения.
const storage = {
  getItem(key) {
    return window.localStorage.getItem(key);
  },
  setItem(key, value) {
    window.localStorage.setItem(key, value);
  },
  removeItem(key) {
    window.localStorage.removeItem(key);
  },
};
let loaded;

try {
  loaded = loadTasks(storage, storageKey, initialTasks);
} catch (error) {
  loaded = {
    ok: false,
    source: "fallback",
    tasks: initialTasks.map((task) => ({ ...task })),
    error: `Хранилище не инициализировано: ${error.message}`,
  };
  console.error(error);
}

let currentTasks = loaded.tasks;
let currentFilter = "all";
let editingId = null;

elements.datasetLabel.textContent = isVariant
  ? `Индивидуальный вариант: ${variantNumber ?? "не указан"}`
  : "Общий контрольный набор";

if (loaded.source === "storage") {
  elements.storageStatus.textContent = "Данные восстановлены из localStorage.";
} else if (loaded.ok) {
  elements.storageStatus.textContent =
    "Используется исходный набор; сохранённых данных пока нет.";
} else {
  elements.storageStatus.textContent = loaded.error;
  elements.storageStatus.classList.add("is-warning");
}

function renderApp() {
  const visibleTasks = getVisibleTasks(currentTasks, currentFilter);

  renderTaskList(elements.list, visibleTasks);
  renderSummary(elements.summary, currentTasks, visibleTasks.length);
  renderEmptyState(elements.empty, currentTasks.length, visibleTasks.length);

  elements.filters.querySelectorAll("[data-filter]").forEach((button) => {
    const isActive = button.dataset.filter === currentFilter;

    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function clearFieldError(name) {
  const input = elements.form.elements.namedItem(name);
  const message = elements.form.querySelector(`[data-error-for="${name}"]`);

  if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) {
    input.setCustomValidity("");
    input.removeAttribute("aria-invalid");
  }
  if (message) {
    message.textContent = "";
  }
}

function clearFormErrors() {
  for (const name of ["id", "title", "priority"]) {
    clearFieldError(name);
  }
  elements.formMessage.textContent = "";
}

function showFormErrors(errors) {
  clearFormErrors();

  for (const [name, text] of Object.entries(errors)) {
    const input = elements.form.elements.namedItem(name);
    const message = elements.form.querySelector(`[data-error-for="${name}"]`);
    if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) {
      input.setCustomValidity(text);
      input.setAttribute("aria-invalid", "true");
    }
    if (message) {
      message.textContent = text;
    }
  }

  elements.form.reportValidity();
}

function setFormMode(id = null) {
  if (id === null) {
    editingId = null;
    elements.form.reset();
    clearFormErrors();

    elements.idInput.disabled = false;
    elements.formHeading.textContent = "Добавление задачи";
    elements.formMode.textContent = "Режим создания новой задачи.";
    elements.submitButton.textContent = "Добавить задачу";
    elements.cancelButton.hidden = true;
    elements.idInput.focus();
    return;
  }

  const task = findTaskById(currentTasks, id);

  if (!task) {
    elements.message.textContent = "Задача для редактирования не найдена";
    return;
  }

  editingId = id;
  clearFormErrors();

  elements.idInput.value = task.id;
  elements.titleInput.value = task.title;
  elements.priorityInput.value = task.priority;
  elements.idInput.disabled = true;

  elements.formHeading.textContent = "Редактирование задачи";
  elements.formMode.textContent = `Редактируется задача ${id}.`;
  elements.submitButton.textContent = "Сохранить изменения";
  elements.cancelButton.hidden = false;
  elements.titleInput.focus();
}

function persistCurrentTasks(successMessage) {
  const saved = saveTasks(storage, storageKey, currentTasks);

  elements.storageStatus.classList.toggle("is-warning", !saved.ok);

  if (saved.ok) {
    elements.storageStatus.textContent = "Изменения сохранены в localStorage.";
    elements.message.textContent = successMessage;
  } else {
    elements.storageStatus.textContent = saved.error;
    elements.message.textContent = `${successMessage} ${saved.error}`;
  }

  renderApp();
  return saved;
}

// Готовая вспомогательная функция из логики ПР3. После полной перерисовки
// возвращает фокус на действие той же задачи либо на активный фильтр.
function restoreTaskFocus(id, action) {
  const actionButton = elements.list.querySelector(
    `[data-task-id="${id}"] button[data-action="${action}"]`,
  );
  const filterButton = elements.filters.querySelector(`[data-filter="${currentFilter}"]`);
  (actionButton ?? filterButton)?.focus();
}

function handleFormSubmit(event) {
  event.preventDefault();

  const formData = new FormData(elements.form);
  const draft = {
    id: formData.get("id"),
    title: formData.get("title"),
    priority: formData.get("priority"),
  };

  const validation = validateTaskDraft(draft, currentTasks, editingId);

  if (!validation.ok) {
    showFormErrors(validation.errors);
    return;
  }

  const { id, title, priority } = validation.value;
  const isEditing = editingId !== null;
  let result;
  let successMessage;

  if (isEditing) {
    result = updateTask(currentTasks, id, title, priority);
    successMessage = "Задача изменена.";
  } else {
    result = addTask(currentTasks, id, title, priority);
    successMessage = "Задача добавлена.";
  }

  if (!result.ok) {
    elements.formMessage.textContent = result.error;
    return;
  }

  currentTasks = result.tasks;
  setFormMode();
  persistCurrentTasks(successMessage);
}

function handleTaskListClick(event) {
  const button = event.target.closest("button");

  if (!button || !elements.list.contains(button)) {
    return;
  }

  const action = button.dataset.action;

  if (!["toggle", "edit", "delete"].includes(action)) {
    return;
  }

  const card = button.closest("[data-task-id]");

  if (!card || !elements.list.contains(card)) {
    return;
  }

  const id = Number(card.dataset.taskId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    elements.message.textContent = "Некорректный id задачи";
    return;
  }

  const task = findTaskById(currentTasks, id);

  if (!task) {
    elements.message.textContent = "Задача с таким id не найдена";
    return;
  }

  if (action === "edit") {
    elements.message.textContent = "";
    setFormMode(id);
    return;
  }

  let result;
  let successMessage;

  if (action === "toggle") {
    result = setTaskCompleted(currentTasks, id, !task.completed);
    successMessage = "Статус изменён.";
  } else {
    result = removeTask(currentTasks, id);
    successMessage = "Задача удалена.";
  }

  if (!result.ok) {
    elements.message.textContent = result.error;
    return;
  }

  currentTasks = result.tasks;

  if (action === "delete" && editingId === id) {
    setFormMode();
  }

  persistCurrentTasks(successMessage);
  restoreTaskFocus(id, action);
}

function handleFilterClick(event) {
  const button = event.target.closest("[data-filter]");

  if (!button || !elements.filters.contains(button)) {
    return;
  }

  const filter = button.dataset.filter;

  if (!["all", "pending", "completed"].includes(filter)) {
    return;
  }

  currentFilter = filter;
  elements.message.textContent = "";
  renderApp();
}

function handleResetClick() {
  const result = removeSavedTasks(storage, storageKey);

  currentTasks = initialTasks.map((task) => ({ ...task }));
  currentFilter = "all";
  setFormMode();

  elements.storageStatus.classList.toggle("is-warning", !result.ok);

  if (result.ok) {
    elements.storageStatus.textContent =
      "Восстановлен исходный набор; сохранённые данные удалены.";
    elements.message.textContent = "Данные сброшены.";
  } else {
    elements.storageStatus.textContent = result.error;
    elements.message.textContent = result.error;
  }

  // После удаления ключа не вызываем persistCurrentTasks.
  renderApp();
}

// Подписки выполняются один раз. Отрисовка не добавляет обработчики.
elements.form.addEventListener("submit", handleFormSubmit);
elements.form.addEventListener("input", (event) => {
  if (
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLSelectElement
  ) {
    clearFieldError(event.target.name);
  }
});
elements.list.addEventListener("click", handleTaskListClick);
elements.filters.addEventListener("click", handleFilterClick);
elements.cancelButton.addEventListener("click", () => setFormMode());
elements.resetButton.addEventListener("click", handleResetClick);

try {
  setFormMode();
  renderApp();
} catch (error) {
  elements.message.textContent = `Ошибка запуска: ${error.message}`;
  console.error(error);
}
