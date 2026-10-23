export const STORAGE_VERSION = 1;

export function isValidTaskList(value) {
  if (!Array.isArray(value)) {
    return false;
  }

  const usedIds = new Set();

  for (const task of value) {
    if (task === null || typeof task !== "object" || Array.isArray(task)) {
      return false;
    }

    if (!Number.isSafeInteger(task.id) || task.id <= 0) {
      return false;
    }

    if (usedIds.has(task.id)) {
      return false;
    }

    if (typeof task.title !== "string") {
      return false;
    }

    if (task.title.length < 1 || task.title.length > 100) {
      return false;
    }

    // Хранилище не исправляет данные: название уже должно быть нормализовано.
    if (task.title !== task.title.trim()) {
      return false;
    }

    if (typeof task.completed !== "boolean") {
      return false;
    }

    if (!["low", "medium", "high"].includes(task.priority)) {
      return false;
    }

    usedIds.add(task.id);
  }

  return true;
}

export function loadTasks(storage, key, fallbackTasks) {
  // Независимые объекты нужны и при отсутствии записи, и при ошибке чтения.
  const initialTasks = fallbackTasks.map((task) => ({ ...task }));

  try {
    const rawValue = storage.getItem(key);

    if (rawValue === null) {
      return {
        ok: true,
        source: "initial",
        tasks: initialTasks,
      };
    }

    const savedData = JSON.parse(rawValue);

    if (savedData === null || typeof savedData !== "object" || Array.isArray(savedData)) {
      throw new Error("Сохранённые данные должны быть объектом");
    }

    if (savedData.version !== STORAGE_VERSION) {
      throw new Error("Неподдерживаемая версия сохранённых данных");
    }

    if (!isValidTaskList(savedData.tasks)) {
      throw new Error("Сохранённый список задач имеет неверную структуру");
    }

    const restoredTasks = savedData.tasks.map((task) => ({ ...task }));

    return {
      ok: true,
      source: "storage",
      tasks: restoredTasks,
    };
  } catch (error) {
    return {
      ok: false,
      source: "fallback",
      tasks: initialTasks,
      error: `Не удалось прочитать сохранённые задачи: ${error.message}`,
    };
  }
}

export function saveTasks(storage, key, tasks) {
  if (!isValidTaskList(tasks)) {
    return {
      ok: false,
      error: "Некорректный список задач не сохранён",
    };
  }

  try {
    const savedData = {
      version: STORAGE_VERSION,
      tasks,
    };

    const serializedTasks = JSON.stringify(savedData);
    storage.setItem(key, serializedTasks);

    return {
      ok: true,
    };
  } catch (error) {
    return {
      ok: false,
      error: `Изменения доступны в памяти, но не сохранены: ${error.message}`,
    };
  }
}

export function removeSavedTasks(storage, key) {
  try {
    // Не вызываем clear(): данные других страниц должны сохраниться.
    storage.removeItem(key);

    return {
      ok: true,
    };
  } catch (error) {
    return {
      ok: false,
      error: `Не удалось удалить сохранённые данные: ${error.message}`,
    };
  }
}
