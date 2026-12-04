import { ApiError } from './errors.js';

const required = ['title', 'priority', 'categoryId'];

export function validateTaskInput(value, { partial = false, categoryIds } = {}) {
  const message = 'Проверьте поля задачи.';
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'VALIDATION_ERROR', message, { body: 'Ожидается объект JSON.' });
  }

  const details = Object.create(null);
  const allowed = partial ? [...required, 'completed'] : required;
  const keys = Object.keys(value);
  if (partial && keys.length === 0) details.body = 'Укажите хотя бы одно поле.';
  for (const key of keys) {
    if (!allowed.includes(key)) details[key] = 'Поле недоступно для записи.';
  }
  if (!partial) {
    for (const key of required) {
      if (!Object.hasOwn(value, key)) details[key] = 'Обязательное поле.';
    }
  }

  const result = {};
  if (Object.hasOwn(value, 'title')) {
    const title = typeof value.title === 'string' ? value.title.trim() : '';
    if (title.length < 1 || title.length > 100) details.title = 'Введите от 1 до 100 символов.';
    else result.title = title;
  }
  if (Object.hasOwn(value, 'priority')) {
    if (!['low', 'medium', 'high'].includes(value.priority)) details.priority = 'Допустимы low, medium, high.';
    else result.priority = value.priority;
  }
  if (Object.hasOwn(value, 'categoryId')) {
    if (!Number.isSafeInteger(value.categoryId) || value.categoryId < 1 || !categoryIds.has(value.categoryId)) {
      details.categoryId = 'Укажите числовой id существующей категории.';
    } else result.categoryId = value.categoryId;
  }
  if (partial && Object.hasOwn(value, 'completed')) {
    if (typeof value.completed !== 'boolean') details.completed = 'Ожидается true или false.';
    else result.completed = value.completed;
  }
  if (Object.keys(details).length) throw new ApiError(400, 'VALIDATION_ERROR', message, details);
  return result;
}
