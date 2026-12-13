import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';
import { request, startServer } from '../support/http.js';

async function withHealth(ping, run) {
  const lines = [];
  const logger = createLogger({ output: (line) => lines.push(JSON.parse(line)) });
  const store = new Proxy(
    { ping },
    {
      get(target, key) {
        if (key !== 'ping') {
          throw new Error('В health запрещено обращаться к другим методам хранилища.');
        }
        return target.ping;
      },
    },
  );
  const running = await startServer(createApp({ store, logger, releaseVersion: '1.0.0' }));
  try {
    await run(running.origin, lines);
  } finally {
    await running.close();
  }
}

test('GET /health/live отвечает 200 без обращения к PostgreSQL', async () => {
  let calls = 0;
  await withHealth(
    () => {
      calls += 1;
      throw new Error('База недоступна');
    },
    async (origin) => {
      const { response, body } = await request(origin, '/health/live');
      assert.equal(response.status, 200);
      assert.deepEqual(body, { status: 'ok' });
      assert.equal(calls, 0);
    },
  );
});

test('GET /health/ready отвечает 200 и сообщает версию при доступной базе', async () => {
  await withHealth(
    async () => true,
    async (origin) => {
      const { response, body } = await request(origin, '/health/ready');
      assert.equal(response.status, 200);
      assert.deepEqual(body, { status: 'ready', version: '1.0.0' });
    },
  );
});

test('GET /health/ready отвечает 503 без внутренних деталей при отказе базы', async () => {
  const check = async (origin) => {
    const { response, body } = await request(origin, '/health/ready');
    assert.equal(response.status, 503);
    assert.deepEqual(body, { status: 'not_ready', version: '1.0.0' });
    assert.doesNotMatch(JSON.stringify(body), /DATABASE_SECRET/);
  };
  await withHealth(async () => false, check);
  await withHealth(async () => {
    throw new Error('DATABASE_SECRET');
  }, check);
});

test('вариант 1: принимает только безопасный входной X-Request-Id длиной до 64', async () => {
  await withHealth(
    async () => true,
    async (origin, lines) => {
      for (const accepted of ['demo-1_A.b', 'a'.repeat(64)]) {
        const { response } = await request(origin, '/health/live', {
          headers: { 'X-Request-Id': accepted },
        });
        assert.equal(response.headers.get('x-request-id'), accepted);
        assert.equal(lines.at(-1).requestId, accepted);
      }
      for (const rejected of ['bad id', 'bad/id', 'x'.repeat(65)]) {
        const { response } = await request(origin, '/health/live', {
          headers: { 'X-Request-Id': rejected },
        });
        const generated = response.headers.get('x-request-id');
        assert.notEqual(generated, rejected);
        assert.match(generated, /^[a-f0-9-]{36}$/);
        assert.equal(lines.at(-1).requestId, generated);
      }
    },
  );
});
