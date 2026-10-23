import assert from "node:assert/strict";
import { demoTasks } from "../src/data.js";
import { validateTaskDraft } from "../src/form-validation.js";
import {
  addTask,
  updateTask,
  setTaskCompleted,
  removeTask,
  getTaskStats,
} from "../src/task-service.js";
import { loadTasks, saveTasks } from "../src/task-storage.js";

const values = new Map();
const storage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
};

const boundary = validateTaskDraft(
  { id: "20", title: "x".repeat(100), priority: "high" },
  demoTasks,
);
assert.equal(boundary.ok, true);
assert.equal(
  validateTaskDraft({ id: "20", title: "x".repeat(101), priority: "high" }, demoTasks).ok,
  false,
);
console.log("OK: граница формы — 100 символов принимаются, 101 отклоняется.");

const changed = updateTask(demoTasks, 1, "Новое название", "low").tasks;
assert.equal(saveTasks(storage, "tasks", changed).ok, true);
const loaded = loadTasks(storage, "tasks", demoTasks);
assert.equal(loaded.source, "storage");
assert.equal(loaded.tasks[0].completed, true);
assert.equal(loaded.tasks[0].title, "Новое название");
assert.notEqual(loaded.tasks[0], changed[0]);
console.log(
  "OK: повторное чтение JSON сохраняет редактирование и completed; копии независимы.",
);

values.set("tasks", JSON.stringify({ version: 1, tasks: [demoTasks[0], demoTasks[0]] }));

const fallback = loadTasks(storage, "tasks", demoTasks);
assert.equal(fallback.source, "fallback");
assert.deepEqual(fallback.tasks, demoTasks);
assert.notEqual(fallback.tasks[0], demoTasks[0]);
console.log(
  "OK: дубли id в JSON отклоняются целиком, возвращается независимый fallback.",
);

let tasks = demoTasks;
function show(step) {
  console.log(
    JSON.stringify({ step, ids: tasks.map((t) => t.id), ...getTaskStats(tasks) }),
  );
}

show(0);

tasks = addTask(tasks, 20, "Изучить localStorage", "high").tasks;
show(1);

assert.equal(addTask(tasks, 4, "Дубликат", "low").ok, false);
show(2);

tasks = updateTask(tasks, 4, "Подготовить форму задач", "low").tasks;
show(3);

tasks = setTaskCompleted(tasks, 7, true).tasks;
show(4);

tasks = removeTask(tasks, 1).tasks;
show(5);

saveTasks(storage, "tasks", tasks);
tasks = loadTasks(storage, "tasks", demoTasks).tasks;
show(6);

assert.deepEqual(getTaskStats(tasks), {
  total: 4,
  completed: 2,
  pending: 2,
  progress: 50,
});
console.log(
  "OK: общий сценарий проверен на уровне модулей; браузерная перезагрузка проверяется отдельно.",
);
