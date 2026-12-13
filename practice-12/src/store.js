import { readFile } from 'node:fs/promises';
import { buildListTasksQuery, buildUpdateTaskQuery, taskColumns } from './query-builders.js';

const noFilters = { completed: null, priority: null, categoryId: null, q: '' };

export function createPostgresStore(pool) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('Требуется пул PostgreSQL.');

  return {
    async ping() {
      const result = await pool.query('SELECT 1 AS ok');
      return result.rows[0]?.ok === 1;
    },

    async listCategories() {
      const result = await pool.query('SELECT id, name FROM public.categories ORDER BY id');
      return result.rows;
    },

    async listTasks(filters = noFilters) {
      const query = buildListTasksQuery(filters);
      const result = await pool.query(query);
      console.table(result.rows);
      return result.rows;
    },

    async getTask(id) {
      const { rows } = await pool.query(`SELECT ${taskColumns} FROM public.tasks WHERE id = $1`, [id]);
      return rows[0] ?? null;
    },

    async createTask(value) {
      const { title, priority, categoryId } = value;
      const { rows } = await pool.query(
        `INSERT INTO public.tasks (title, priority, category_id)
         VALUES ($1, $2, $3) RETURNING ${taskColumns}`,
        [title, priority, categoryId],
      );
      return rows[0];
    },

    async updateTask(id, changes) {
      const query = buildUpdateTaskQuery(id, changes);
      const { rows } = await pool.query(query);
      return rows[0] ?? null;
    },

    async deleteTask(id) {
      const { rowCount } = await pool.query('DELETE FROM public.tasks WHERE id = $1', [id]);
      return rowCount === 1;
    },

    async reset() {
      const seed = await readFile(new URL('../sql/02_seed.sql', import.meta.url), 'utf8');
      const client = await pool.connect();
      let releaseError;
      try {
        await client.query('BEGIN');
        await client.query('LOCK TABLE public.tasks, public.categories IN SHARE ROW EXCLUSIVE MODE');
        await client.query('DELETE FROM public.tasks');
        await client.query('DELETE FROM public.categories');
        // В seed-файле каждый SQL-оператор завершается точкой с запятой в конце строки.
        for (const statement of seed.trim().split(/;\s*(?:\r?\n|$)/)) {
          if (statement.trim()) await client.query(statement);
        }
        await client.query('COMMIT');
        return { reset: true, total: 12 };
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          releaseError = rollbackError;
        }
        throw error;
      } finally {
        client.release(releaseError);
      }
    },
  };
}
