import { format } from 'node:util';
import type { Env } from './config.ts';

/** The `service` label in Loki, in the style of the other backends (RTRADING-API...). */
export const SERVICE = 'FUKADEN-SERVER';

export type Level = 'debug' | 'info' | 'warn' | 'error';
const LEVELS: Level[] = ['debug', 'info', 'warn', 'error'];

/** Sends at most this many lines per push, and pushes at least this often. */
const BATCH = 500;
const INTERVAL_MS = 1000;
/** While Loki cannot be reached, lines wait; past this many the oldest are dropped. */
const MAX_QUEUED = 10_000;

interface Entry {
  level: Level;
  /** Nanoseconds since the epoch, as Loki wants it. */
  ts: string;
  line: string;
}

export interface LoggingOptions {
  endpoint: string;
  service: string;
  /** The `env` label: production or development. */
  env: string;
  minLevel: Level;
  fetch?: typeof fetch;
  now?: () => number;
}

/**
 * Pushes log lines to Loki's HTTP API in batches (the Node counterpart of tracing-loki in
 * rtrading-api). Labels: service, env, level. Each line is JSON with the message and the pid.
 */
export class LokiLogger {
  private queue: Entry[] = [];
  private timer: NodeJS.Timeout | undefined;
  private sending: Promise<void> | undefined;
  private readonly url: string;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private readonly options: LoggingOptions;

  constructor(options: LoggingOptions) {
    this.options = options;
    this.url = `${options.endpoint.replace(/\/+$/, '')}/loki/api/v1/push`;
    this.fetch = options.fetch ?? fetch;
    this.now = options.now ?? Date.now;
  }

  log(level: Level, message: string): void {
    if (LEVELS.indexOf(level) < LEVELS.indexOf(this.options.minLevel)) return;
    const line = JSON.stringify({ message, pid: process.pid });
    this.queue.push({ level, ts: `${this.now()}000000`, line });
    if (this.queue.length > MAX_QUEUED) this.queue.splice(0, this.queue.length - MAX_QUEUED);
    if (this.queue.length >= BATCH) void this.flush();
    else this.timer ??= setTimeout(() => void this.flush(), INTERVAL_MS).unref();
  }

  /** Sends everything waiting. Lines that fail to send stay queued for the next push. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    await this.sending;
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0, BATCH);
    let sent = false;
    this.sending = this.push(batch).then(
      () => {
        sent = true;
      },
      (error: unknown) => {
        this.queue.unshift(...batch);
        if (this.queue.length > MAX_QUEUED) this.queue.length = MAX_QUEUED;
        process.stderr.write(`loki push failed: ${String(error)}\n`);
        this.timer ??= setTimeout(() => void this.flush(), INTERVAL_MS * 5).unref();
      },
    );
    await this.sending;
    this.sending = undefined;
    if (sent && this.queue.length > 0) await this.flush();
  }

  private async push(batch: Entry[]): Promise<void> {
    const { service, env } = this.options;
    const streams = LEVELS.map((level) => ({
      stream: { service, env, level },
      values: batch.filter((e) => e.level === level).map((e) => [e.ts, e.line]),
    })).filter((s) => s.values.length > 0);
    const response = await this.fetch(this.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ streams }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }
}

export interface Logging {
  /** Sends what is still waiting; call before the process exits. */
  flush: () => Promise<void>;
}

const CONSOLE_LEVELS: [keyof Console & ('debug' | 'log' | 'info' | 'warn' | 'error'), Level][] = [
  ['debug', 'debug'],
  ['log', 'info'],
  ['info', 'info'],
  ['warn', 'warn'],
  ['error', 'error'],
];

/**
 * Like rtrading-api's `trace::init`: with APP_LOKI_ENDPOINT set (and not empty), every log line of
 * the process goes to Loki: `console` is redirected, so the libraries' lines (Colyseus...) go too.
 * Without it, logs stay on stdout. Crashes are logged either way.
 */
export function initLogging(env: Env, out: Console = console): Logging {
  const endpoint = env['APP_LOKI_ENDPOINT']?.trim();
  const environment = env['APP_ENVIRONMENT']?.trim() || 'development';
  const requested = env['APP_LOG_LEVEL']?.trim().toLowerCase() as Level | undefined;
  const minLevel = requested && LEVELS.includes(requested) ? requested : 'info';

  let flush = async () => {};
  if (endpoint) {
    const logger = new LokiLogger({
      endpoint,
      service: SERVICE,
      env: environment === 'production' ? 'production' : 'development',
      minLevel,
    });
    for (const [method, level] of CONSOLE_LEVELS) {
      out[method] = (...args: unknown[]) => logger.log(level, format(...args));
    }
    flush = () => logger.flush();
  } else if (minLevel !== 'debug') {
    out.debug = () => {};
  }

  const crash = (kind: string) => (error: unknown) => {
    process.stderr.write(`[${kind}] ${format(error)}\n`);
    out.error(`[${kind}]`, error);
    void flush().finally(() => process.exit(1));
  };
  process.on('uncaughtException', crash('uncaughtException'));
  process.on('unhandledRejection', crash('unhandledRejection'));

  out.info(`[${SERVICE}] logging initialized (env: ${environment})`);
  return { flush };
}
