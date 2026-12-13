import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { createLogger, requestLogger } from '../../src/logger.js';
import { request, startServer } from '../support/http.js';

function capture(level = 'info') {
  const lines = [];
  const logger = createLogger({
    level,
    output: (line) => lines.push(line),
    clock: () => new Date('2026-01-01T00:00:00.000Z'),
  });
  return { logger, lines };
}

test('logger пишет одну JSON-запись с обязательными полями', () => {
  const { logger, lines } = capture();
  logger.info('server_started', { port: 5505 });
  assert.equal(lines.length, 1);
  assert.deepEqual(lines[0].split('\n').slice(1), ['']);
  assert.deepEqual(JSON.parse(lines[0]), {
    timestamp: '2026-01-01T00:00:00.000Z',
    level: 'info',
    event: 'server_started',
    port: 5505,
  });
});

test('logger отбрасывает события ниже настроенного уровня', () => {
  const { logger, lines } = capture('warn');
  logger.debug('debug_event');
  logger.info('info_event');
  logger.warn('warning_event');
  logger.error('error_event');
  assert.deepEqual(
    lines.map((line) => JSON.parse(line).level),
    ['warn', 'error'],
  );
  assert.throws(() => createLogger({ level: 'invalid' }), /уровень/);
});

test('logger скрывает password, authorization, cookie и connectionString', () => {
  const { logger, lines } = capture();
  logger.info('example', {
    PASSWORD: 'secret-password',
    context: { Authorization: 'secret-token', Cookie: 'secret-cookie' },
    nested: [{ connectionString: 'secret-url', status: 200 }],
  });
  assert.doesNotMatch(lines[0], /secret-/);
  const entry = JSON.parse(lines[0]);
  assert.equal(entry.PASSWORD, '[REDACTED]');
  assert.deepEqual(entry.context, { Authorization: '[REDACTED]', Cookie: '[REDACTED]' });
  assert.deepEqual(entry.nested, [{ connectionString: '[REDACTED]', status: 200 }]);
});

test('requestLogger возвращает X-Request-Id и фиксирует метод, путь, статус и durationMs', async () => {
  const { logger, lines } = capture();
  const ticks = [10, 14.2];
  const app = express();
  app.use(requestLogger({ logger, createRequestId: () => 'fixed-id', clock: () => ticks.shift() }));
  app.get('/example', (_req, res) => res.status(202).json({ ok: true }));
  const running = await startServer(app);
  try {
    const { response } = await request(running.origin, '/example?q=secret');
    assert.equal(response.headers.get('x-request-id'), 'fixed-id');
    const entry = JSON.parse(lines[0]);
    assert.equal(entry.event, 'http_request');
    assert.equal(entry.requestId, 'fixed-id');
    assert.equal(entry.method, 'GET');
    assert.equal(entry.path, '/example');
    assert.equal(entry.status, 202);
    assert.ok(Math.abs(entry.durationMs - 4.2) < 0.0001);
    assert.doesNotMatch(lines[0], /secret/);
  } finally {
    await running.close();
  }
});
