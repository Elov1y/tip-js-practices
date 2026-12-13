import assert from 'node:assert/strict';
import test from 'node:test';
import { createShutdown } from '../../src/lifecycle.js';

function fixture(close) {
  const calls = [];
  const shutdown = createShutdown({
    server: {
      close(done) {
        calls.push('server.close');
        close(done);
      },
      closeAllConnections() {
        calls.push('server.closeAllConnections');
      },
    },
    pool: {
      async end() {
        calls.push('pool.end');
      },
    },
    logger: {
      info(event, fields) {
        calls.push([event, fields.signal]);
      },
      error(event, fields) {
        calls.push([event, fields.signal]);
      },
    },
    timeoutMs: 30,
  });
  return { calls, shutdown };
}

test('shutdown прекращает приём запросов, закрывает pool и пишет итоговый лог', async () => {
  const { calls, shutdown } = fixture((done) => done());
  await shutdown('SIGTERM');
  assert.deepEqual(calls, ['server.close', 'pool.end', ['shutdown_complete', 'SIGTERM']]);
});

test('повторный shutdown возвращает тот же promise и не закрывает ресурсы дважды', async () => {
  const { calls, shutdown } = fixture((done) => done());
  const first = shutdown('SIGINT');
  assert.equal(first, shutdown('SIGTERM'));
  await first;
  assert.equal(first, shutdown('SIGINT'));
  assert.deepEqual(calls, ['server.close', 'pool.end', ['shutdown_complete', 'SIGINT']]);
});

test('shutdown завершается ошибкой после ограниченного таймаута', async () => {
  const { calls, shutdown } = fixture(() => {});
  await assert.rejects(shutdown('SIGTERM'), /время остановки/);
  assert.deepEqual(calls, [
    'server.close',
    'server.closeAllConnections',
    ['shutdown_failed', 'SIGTERM'],
  ]);
});
