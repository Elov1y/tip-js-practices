import assert from "node:assert/strict";
import { demoTasks, variantTasks, variantNumber } from "../src/data.js";
import { addTask, updateTask, removeTask, getTaskStats } from "../src/task-service.js";
import { saveTasks, loadTasks, removeSavedTasks } from "../src/task-storage.js";

const entries = new Map();
const storage = {
  getItem: (key) => entries.get(key) ?? null,
  setItem: (key, value) => entries.set(key, value),
  removeItem: (key) => entries.delete(key),
};

const key = "tip-js-practice-04:variant";
const demoKey = "tip-js-practice-04:demo";

const initial = JSON.stringify(variantTasks);

assert.equal(variantNumber, 1);
assert.equal(saveTasks(storage, demoKey, demoTasks).ok, true);

const demoBefore = storage.getItem(demoKey);

let tasks = loadTasks(storage, key, variantTasks).tasks;

function check(step, ids) {
  assert.deepEqual(
    tasks.map((t) => t.id),
    ids,
  );
  assert.deepEqual(getTaskStats(tasks), {
    total: ids.length,
    completed: 0,
    pending: ids.length,
    progress: 0,
  });
  console.log(
    `OK: ${step}; id=[${ids}]; всего=${ids.length}; выполнено=0; прогресс=0.0%`,
  );
}

check("Исходный набор", [11, 23, 37, 41, 58, 64]);

tasks = addTask(tasks, 75, "Подготовить демонстрацию учебного проекта", "medium").tasks;
check("Добавление 75", [11, 23, 37, 41, 58, 64, 75]);

tasks = updateTask(tasks, 23, "Уточнить план учебного проекта", "high").tasks;
assert.equal(tasks[1].title, "Уточнить план учебного проекта");
assert.equal(tasks[1].priority, "high");
assert.equal(tasks[1].completed, false);
check("Редактирование 23", [11, 23, 37, 41, 58, 64, 75]);

tasks = removeTask(tasks, 37).tasks;
check("Удаление 37", [11, 23, 41, 58, 64, 75]);

assert.equal(saveTasks(storage, key, tasks).ok, true);

const loaded = loadTasks(storage, key, variantTasks);
assert.equal(loaded.source, "storage");
assert.deepEqual(loaded.tasks, tasks);

tasks = loaded.tasks;
check("Повторное чтение сохранённого JSON", [11, 23, 41, 58, 64, 75]);

assert.equal(storage.getItem(demoKey), demoBefore);
assert.deepEqual(loadTasks(storage, demoKey, demoTasks).tasks, demoTasks);
console.log("OK: общий набор не изменён.");

assert.equal(removeSavedTasks(storage, key).ok, true);
assert.equal(storage.getItem(key), null);

assert.equal(storage.getItem(demoKey), demoBefore);

tasks = loadTasks(storage, key, variantTasks).tasks;
check("Сброс", [11, 23, 37, 41, 58, 64]);

assert.equal(JSON.stringify(variantTasks), initial);
console.log(
  "OK: исходные данные не изменены; браузерная перезагрузка проверяется отдельно.",
);
