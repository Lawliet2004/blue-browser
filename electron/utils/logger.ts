import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Minimal structured file logger for the main process.
 *
 * Writes one JSON object per line to `<userData>/logs/app.log` so boot, IPC,
 * and renderer-forwarded errors survive across runs and are inspectable when a
 * launch or feature silently fails. Rotates once at ~1 MB to bound disk use.
 * All failures degrade to console — logging must never crash the app.
 */
type Level = 'info' | 'warn' | 'error';

const MAX_BYTES = 1_000_000;
let logFile: string | null = null;

function resolveLogFile(): string | null {
  if (logFile) return logFile;
  try {
    const dir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(dir, { recursive: true });
    logFile = path.join(dir, 'app.log');
    return logFile;
  } catch {
    return null;
  }
}

export function log(level: Level, message: string, meta?: unknown): void {
  const line = JSON.stringify({ t: new Date().toISOString(), level, message, ...(meta !== undefined ? { meta } : {}) });
  const console_ = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  console_(`[${level}] ${message}`, meta ?? '');
  const file = resolveLogFile();
  if (!file) return;
  try {
    if (fs.existsSync(file) && fs.statSync(file).size > MAX_BYTES) {
      fs.renameSync(file, `${file}.old`);
    }
    fs.appendFileSync(file, line + '\n');
  } catch {
    /* never throw from logging */
  }
}

export const logInfo = (message: string, meta?: unknown): void => log('info', message, meta);
export const logWarn = (message: string, meta?: unknown): void => log('warn', message, meta);
export const logError = (message: string, meta?: unknown): void => log('error', message, meta);
