import { describe, expect, it, vi } from 'vitest';
import { LokiLogger, SERVICE } from './logging.ts';

function setup(ok = true) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => ({ ok, status: ok ? 204 : 500 }));
  const logger = new LokiLogger({
    endpoint: 'http://loki:3100/',
    service: SERVICE,
    env: 'production',
    minLevel: 'info',
    fetch: fetch as unknown as typeof globalThis.fetch,
    now: () => 1_700_000_000_000,
  });
  const body = (call = 0) => JSON.parse(String(fetch.mock.calls[call]?.[1].body));
  return { fetch, logger, body };
}

describe('LokiLogger', () => {
  it('pushes one stream per level with the service and env labels', async () => {
    const { fetch, logger, body } = setup();
    logger.log('info', 'listening');
    logger.log('error', 'boom');
    logger.log('debug', 'below the level');
    await logger.flush();

    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0]?.[0]).toBe('http://loki:3100/loki/api/v1/push');
    const { streams } = body();
    expect(streams.map((s: { stream: unknown }) => s.stream)).toEqual([
      { service: SERVICE, env: 'production', level: 'info' },
      { service: SERVICE, env: 'production', level: 'error' },
    ]);
    const [ts, line] = streams[0].values[0];
    expect(ts).toBe('1700000000000000000');
    expect(JSON.parse(line)).toEqual({ message: 'listening', pid: process.pid });
  });

  it('keeps the lines when Loki cannot be reached and sends them later', async () => {
    const { fetch, logger, body } = setup(false);
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    logger.log('warn', 'first');
    await logger.flush();
    stderr.mockRestore();

    fetch.mockImplementation(async () => ({ ok: true, status: 204 }));
    logger.log('warn', 'second');
    await logger.flush();

    const messages = body(1).streams[0].values.map(
      ([, l]: [string, string]) => JSON.parse(l).message,
    );
    expect(messages).toEqual(['first', 'second']);
  });
});
