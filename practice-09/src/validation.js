import { ApiError } from './errors.js';

export function parsePositiveId(raw) {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

export function parseFilters(searchParams) {
  const allowed = new Set(['completed', 'priority', 'categoryId', 'q']);
  for (const name of searchParams.keys()) {
    if (!allowed.has(name)) {
      throw new ApiError(400, 'INVALID_QUERY', `Неизвестный параметр: ${name}.`);
    }
    if (searchParams.getAll(name).length !== 1) {
      throw new ApiError(400, 'INVALID_QUERY', `Параметр ${name} не должен повторяться.`);
    }
  }
  const filters = { completed: null, priority: null, categoryId: null, q: '' };
  if (searchParams.has('completed')) {
    const raw = searchParams.get('completed');
    if (raw !== 'true' && raw !== 'false') {
      throw new ApiError(400, 'INVALID_QUERY', 'completed должен быть true или false.');
    }
    filters.completed = raw === 'true';
  }
  if (searchParams.has('priority')) {
    const raw = searchParams.get('priority');
    if (!['low', 'medium', 'high'].includes(raw)) {
      throw new ApiError(400, 'INVALID_QUERY', 'Недопустимый приоритет.');
    }
    filters.priority = raw;
  }
  if (searchParams.has('categoryId')) {
    const id = parsePositiveId(searchParams.get('categoryId'));
    if (id === null) throw new ApiError(400, 'INVALID_QUERY', 'Некорректный id категории.');
    filters.categoryId = id;
  }
  if (searchParams.has('q')) {
    filters.q = searchParams.get('q').trim();
    if (filters.q.length > 100) {
      throw new ApiError(400, 'INVALID_QUERY', 'Поиск должен содержать не более 100 символов.');
    }
  }
  return filters;
}
