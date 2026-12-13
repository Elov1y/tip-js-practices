import { randomUUID } from 'node:crypto';

const levels = ['debug', 'info', 'warn', 'error'];
const sensitiveKeys = new Set(['password', 'authorization', 'cookie', 'connectionstring']);
const requestIdPattern = /^[A-Za-z0-9._-]{1,64}$/;

export function createLogger({
  level = 'info',
  output = (line) => process.stdout.write(line),
  clock = () => new Date(),
} = {}) {
  const threshold = levels.indexOf(level);
  if (threshold === -1) {
    throw new TypeError('Неизвестный уровень журнала.');
  }

  return Object.fromEntries(
    levels.map((name, index) => [
      name,
      (event, fields = {}) => {
        if (index >= threshold) {
          const entry = { ...fields, timestamp: clock().toISOString(), level: name, event };
          const json = JSON.stringify(entry, (key, value) =>
            sensitiveKeys.has(key.toLowerCase()) ? '[REDACTED]' : value,
          );
          output(`${json}\n`);
        }
      },
    ]),
  );
}

export function requestLogger({
  logger,
  createRequestId = randomUUID,
  clock = () => performance.now(),
}) {
  return (req, res, next) => {
    const incoming = req.get('X-Request-Id');
    const requestId = incoming && requestIdPattern.test(incoming) ? incoming : createRequestId();
    const start = clock();
    const path = req.path;
    res.set('X-Request-Id', requestId);
    res.once('finish', () => {
      logger.info('http_request', {
        requestId,
        method: req.method,
        path,
        status: res.statusCode,
        durationMs: clock() - start,
      });
    });
    next();
  };
}
