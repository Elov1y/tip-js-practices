import { readConfig } from '../src/config.js';
import { createPool } from '../src/db.js';
import { buildListTasksQuery } from '../src/query-builders.js';

const pool = createPool(readConfig().connectionString);

try {
  const query = buildListTasksQuery({ completed: false });
  const { rows } = await pool.query(query);
  console.table(rows);
} finally {
  await pool.end();
}