import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../../src/config.js';

const env = { DATABASE_URL: 'postgresql://test' };

test('readConfig читает API_HOST и отклоняет пробельное значение', () => {
  assert.equal(readConfig({ ...env, API_HOST: '0.0.0.0' }).host, '0.0.0.0');
  for (const API_HOST of ['', ' ', 'a b', 'a'.repeat(256)]) {
    assert.throws(() => readConfig({ ...env, API_HOST }), /API_HOST/);
  }
});

test('readConfig применяет безопасные значения NODE_ENV, LOG_LEVEL и RELEASE_VERSION', () => {
  const config = readConfig(env);
  assert.equal(config.host, '127.0.0.1');
  assert.equal(config.environment, 'development');
  assert.equal(config.logLevel, 'info');
  assert.equal(config.releaseVersion, '0.0.0-local');
});

test('readConfig отклоняет неизвестные environment, log level и release version', () => {
  for (const [key, value] of [
    ['NODE_ENV', 'staging'],
    ['LOG_LEVEL', 'verbose'],
    ['RELEASE_VERSION', '1.0.0 beta'],
    ['RELEASE_VERSION', 'a'.repeat(65)],
  ]) {
    assert.throws(() => readConfig({ ...env, [key]: value }), new RegExp(key));
  }
  const config = readConfig({
    ...env,
    NODE_ENV: 'test',
    LOG_LEVEL: 'warn',
    RELEASE_VERSION: '1.0.0-rc_1',
  });
  assert.equal(config.environment, 'test');
  assert.equal(config.logLevel, 'warn');
  assert.equal(config.releaseVersion, '1.0.0-rc_1');
});

test('readConfig запрещает ENABLE_DEBUG_RESET=true в production', () => {
  assert.throws(
    () => readConfig({ ...env, NODE_ENV: 'production', ENABLE_DEBUG_RESET: 'true' }),
    /ENABLE_DEBUG_RESET/,
  );
  assert.equal(readConfig({ ...env, NODE_ENV: 'production' }).enableDebugReset, false);
});
