import { useState } from 'react';
import { validateTaskDraft } from '../domain/task-service.js';
export default function TaskForm({ categories, initialTask = null, onSave, onCancel }) {
  const emptyDraft = () => ({ title: '', priority: 'medium', categoryId: String(categories[0]?.id ?? '') });
  const [draft, setDraft] = useState(() => initialTask
    ? { title: initialTask.title, priority: initialTask.priority, categoryId: String(initialTask.categoryId) } : emptyDraft());
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState('');
  function change(event) {
    setDraft(previous => ({ ...previous, [event.target.name]: event.target.value }));
  }
  function submit(event) {
    event.preventDefault();
    const result = validateTaskDraft(draft, categories);
    setErrors(result.errors);
    setSaveError('');
    if (!result.valid) return;
    if (onSave(result.value) === true) setDraft(emptyDraft());
    else setSaveError('Сохранить задачу не удалось. Введённые данные сохранены в форме.');
  }
  function cancel() {
    setDraft(emptyDraft()); setErrors({}); setSaveError(''); onCancel();
  }
  const aria = name => ({ 'aria-invalid': Boolean(errors[name]), 'aria-describedby': errors[name] ? `error-${name}` : undefined });
  return <section aria-label="Форма задачи">
    <h2>{initialTask ? `Редактирование задачи ${initialTask.id}` : 'Новая задача'}</h2>
    <form noValidate onSubmit={submit}>
      <label htmlFor="task-title">Название</label>
      <input id="task-title" name="title" value={draft.title} onChange={change} {...aria('title')} />
      {errors.title && <p id="error-title" role="alert">{errors.title}</p>}
      <label htmlFor="task-priority">Приоритет</label>
      <select id="task-priority" name="priority" value={draft.priority} onChange={change} {...aria('priority')}>
        <option value="low">Низкий</option><option value="medium">Средний</option><option value="high">Высокий</option>
      </select>
      {errors.priority && <p id="error-priority" role="alert">{errors.priority}</p>}
      <label htmlFor="task-category">Категория</label>
      <select id="task-category" name="categoryId" value={draft.categoryId} onChange={change} {...aria('categoryId')}>
        {categories.map(category => <option key={category.id} value={String(category.id)}>{category.name}</option>)}
      </select>
      {errors.categoryId && <p id="error-categoryId" role="alert">{errors.categoryId}</p>}
      {saveError && <p role="alert">{saveError}</p>}
      <div><button type="submit">Сохранить</button><button type="button" onClick={cancel}>Отмена</button></div>
    </form>
  </section>;
}
