// Чистая функция: не обращается к форме, DOM или localStorage.
export function validateTaskDraft(draft, tasks, editingId = null) {
  const errors = {};
  let id;

  if (editingId === null) {
    // Обычные поля FormData возвращают строки.
    // Другие типы не должны превращаться в корректный id, например true → 1.
    const rawId = draft.id;
    const isString = typeof rawId === "string";
    const isNumber = typeof rawId === "number";

    if ((!isString && !isNumber) || (isString && rawId.trim() === "")) {
      errors.id = "Введите id задачи";
    } else {
      id = Number(rawId);

      if (!Number.isSafeInteger(id) || id <= 0) {
        errors.id = "id должен быть положительным безопасным целым числом";
      } else if (tasks.some((task) => task.id === id)) {
        errors.id = "Задача с таким id уже существует";
      }
    }
  } else {
    // При редактировании disabled-поле id отсутствует в FormData.
    id = editingId;

    if (!Number.isSafeInteger(id) || id <= 0) {
      errors.id = "Некорректный id редактируемой задачи";
    } else if (!tasks.some((task) => task.id === id)) {
      errors.id = "Редактируемая задача не найдена";
    }
  }

  let trimmedTitle = "";

  if (typeof draft.title !== "string") {
    errors.title = "Название должно быть строкой";
  } else {
    trimmedTitle = draft.title.trim();

    if (trimmedTitle.length < 1 || trimmedTitle.length > 100) {
      errors.title = "Название должно содержать от 1 до 100 символов";
    }
  }

  const priority = draft.priority;

  if (!["low", "medium", "high"].includes(priority)) {
    errors.priority = "Выберите приоритет low, medium или high";
  }

  // Не останавливаемся на первой ошибке: возвращаем все ошибки полей.
  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      errors,
    };
  }

  return {
    ok: true,
    value: {
      id,
      title: trimmedTitle,
      priority,
    },
  };
}
