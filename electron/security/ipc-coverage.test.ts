import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { IPC } from '../../shared/ipc-types';
import { Schemas } from './ipc-guard';

/**
 * Coverage guard: every IPC channel registered through safeHandle/safeOn must
 * have a Zod schema in ipc-guard. Channels without a schema are only
 * rate-limited, so a compromised renderer could send arbitrary payloads.
 * This statically scans the handler source so new unguarded channels fail CI.
 */
function registeredChannels(): string[] {
  const src = fs.readFileSync(path.join(__dirname, '..', 'ipc-handlers.ts'), 'utf8');
  const re = /\bsafe(?:Handle|On)(?:<[^(]*>)?\s*\(\s*(?:IPC\.(\w+)|'([^']+)')/g;
  const out = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m[1]) {
      const value = (IPC as Record<string, string>)[m[1]];
      if (value) out.add(value);
    } else if (m[2]) {
      out.add(m[2]);
    }
  }
  return Array.from(out);
}

describe('IPC schema coverage', () => {
  it('every registered safeHandle/safeOn channel has a Zod schema', () => {
    const schemaKeys = new Set(Object.keys(Schemas));
    const channels = registeredChannels();
    const missing = channels.filter((c) => !schemaKeys.has(c));
    if (missing.length) console.error('[ipc-coverage] channels without schema:\n' + missing.join('\n'));
    expect(missing).toEqual([]);
    expect(channels.length).toBeGreaterThan(50);
  });
});
