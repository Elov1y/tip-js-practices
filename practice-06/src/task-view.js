const PRIORITY_LABELS = Object.freeze({ low: "Низкий", medium: "Средний", high: "Высокий" });

function textElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export function createTaskElement(task, category) {
  const card = document.createElement("li");
  card.className = `task-card${task.completed ? " is-completed" : ""}`;
  card.dataset.taskId = String(task.id);
  card.append(textElement("h3", "task-title", task.title));
  const meta = document.createElement("div");
  meta.className = "task-meta";
  meta.append(
    textElement("span", "task-status", task.completed ? "Выполнена" : "В работе"),
    textElement("span", "task-priority", `Приоритет: ${PRIORITY_LABELS[task.priority]}`),
    textElement("span", "task-category", category?.name ?? "Неизвестная категория"),
  );
  const actions = document.createElement("div");
  actions.className = "task-actions";
  for (const [action, label] of [
    ["toggle", task.completed ? "Вернуть в работу" : "Завершить"],
    ["edit", "Изменить"], ["delete", "Удалить"],
  ]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = action;
    button.append(textElement("span", "action-label", label));
    actions.append(button);
  }
  card.append(meta, actions);
  return card;
}

export function renderTaskList(list, tasks, categories) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  list.replaceChildren(...tasks.map((task) => createTaskElement(task, byId.get(task.categoryId))));
}
