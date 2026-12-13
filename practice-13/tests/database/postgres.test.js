import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createPool } from '../../src/db.js';
import { createPostgresStore } from '../../src/store.js';
import { request, startServer } from '../support/http.js';

test('CRUD работает на отдельной учебной базе PostgreSQL', async () => {
  const connectionString = process.env.DATABASE_URL?.trim();
  assert.ok(connectionString, 'Для test:db требуется локальный DATABASE_URL.');

  const pool = createPool(connectionString);
  const store = createPostgresStore(pool);
  try {
    assert.equal(await store.ping(), true);
    await store.reset();
    assert.equal((await store.listTasks()).length, 12);

    const created = await store.createTask({
      title: 'Проверка качества',
      priority: 'high',
      categoryId: 2,
    });
    assert.ok(created.id > 34);
    assert.deepEqual(await store.getTask(created.id), created);

    const updated = await store.updateTask(created.id, { completed: true });
    assert.equal(updated.completed, true);
    assert.equal(await store.deleteTask(created.id), true);
    assert.equal(await store.getTask(created.id), null);
  } finally {
    try {
      await store.reset();
    } finally {
      await pool.end();
    }
  }
});

test('HTTP POST и PATCH записывают задачу в PostgreSQL', async () => {
  const connectionString = process.env.DATABASE_URL?.trim();
  assert.ok(connectionString, 'Для test:db требуется локальный DATABASE_URL.');

  const pool = createPool(connectionString);
  let running;
  let id;
  try {
    running = await startServer(createApp({ store: createPostgresStore(pool) }));
    const json = (method, body) => ({
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const created = await request(
      running.origin,
      '/api/tasks',
      json('POST', { title: 'HTTP и PostgreSQL', priority: 'high', categoryId: 2 }),
    );
    id = created.body?.data?.id;
    assert.equal(created.response.status, 201);
    assert.ok(Number.isInteger(id));
    const updated = await request(
      running.origin,
      `/api/tasks/${id}`,
      json('PATCH', { completed: true }),
    );
    assert.equal(updated.response.status, 200);
    const { rows } = await pool.query(
      'SELECT title, completed FROM public.tasks WHERE id = $1',
      [id],
    );
    assert.deepEqual(rows, [{ title: 'HTTP и PostgreSQL', completed: true }]);
  } finally {
    try {
      await running?.close();
    } finally {
      try {
        if (Number.isInteger(id)) {
          await pool.query('DELETE FROM public.tasks WHERE id = $1', [id]);
        }
      } finally {
        await pool.end();
      }
    }
  }
});
