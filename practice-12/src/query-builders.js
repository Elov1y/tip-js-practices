export const taskColumns = `
  id,
  title,
  completed,
  priority,
  category_id AS "categoryId"`;

// В LIKE/ILIKE символы %, _ и \ имеют специальный смысл. API ПР10 выполнял
// буквальный поиск подстроки, поэтому перед добавлением % их нужно экранировать.
export function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function buildListTasksQuery({ completed, priority, categoryId, q } = {}) {
  const conditions = [];
  const values = [];
  if (completed != null) conditions.push(`completed = $${values.push(completed)}`);
  if (priority != null) conditions.push(`priority = $${values.push(priority)}`);
  if (categoryId != null) conditions.push(`category_id = $${values.push(categoryId)}`);
  if (q) {
    values.push(`%${escapeLikePattern(q)}%`);
    conditions.push(`title ILIKE $${values.length} ESCAPE '\\'`);
  }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  const text = `SELECT ${taskColumns} FROM public.tasks${where} ORDER BY id`;
  return { text, values };
}

export function buildUpdateTaskQuery(id, changes) {
  const columns = { title: 'title', completed: 'completed', priority: 'priority', categoryId: 'category_id' };
  const keys = Object.keys(changes);
  if (keys.length === 0 || keys.some(key => !Object.hasOwn(columns, key))) {
    throw new TypeError('Укажите допустимые поля для изменения задачи.');
  }
  const values = [];
  const assignments = [];
  for (const [field, column] of Object.entries(columns)) {
    if (Object.hasOwn(changes, field)) assignments.push(`${column} = $${values.push(changes[field])}`);
  }
  values.push(id);
  return {
    text: `UPDATE public.tasks SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING ${taskColumns}`,
    values,
  };
}
