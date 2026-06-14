import * as fs from 'node:fs';
import { addPassword, getAllDecryptedPasswords } from '../db/passwords';

/**
 * Exports passwords to a CSV format compatible with most browsers.
 * Format: name,url,username,password
 */
export function exportPasswordsToCsv(profileId: string, filePath: string): void {
  const passwords = getAllDecryptedPasswords(profileId);
  const header = 'name,url,username,password\n';
  const rows = passwords.map(p => {
    const name = `"${p.origin.replace(/"/g, '""')}"`;
    const url = `"${p.actionUrl.replace(/"/g, '""')}"`;
    const user = `"${p.usernameValue.replace(/"/g, '""')}"`;
    const pass = `"${p.password.replace(/"/g, '""')}"`;
    return `${name},${url},${user},${pass}`;
  }).join('\n');

  fs.writeFileSync(filePath, header + rows, 'utf-8');
}

/**
 * Imports passwords from a CSV file.
 */
export function importPasswordsFromCsv(profileId: string, filePath: string): { count: number, errors: string[] } {
  const errors: string[] = [];
  let count = 0;
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const lines = raw.split(/\r?\n/).filter(l => l.trim() !== '');
    
    // Skip header if it looks like one
    const startIdx = lines[0].toLowerCase().includes('password') ? 1 : 0;

    for (let i = startIdx; i < lines.length; i++) {
      try {
        // Simple CSV parser for quoted fields
        const parts = lines[i].match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
        if (!parts || parts.length < 3) continue;

        const clean = (s: string) => s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1).replace(/""/g, '"') : s;
        
        const name = clean(parts[0]);
        const url = clean(parts[1]);
        const user = clean(parts[2]);
        const pass = parts[3] ? clean(parts[3]) : '';

        if (!url || !user || !pass) continue;

        addPassword(profileId, {
          origin: new URL(url).origin,
          actionUrl: url,
          usernameElement: '',
          passwordElement: '',
          usernameValue: user,
          passwordValue: pass,
          displayName: name || new URL(url).host,
          avatarUrl: '',
        });
        count++;
      } catch (e) {
        errors.push(`Line ${i + 1}: ${String(e)}`);
      }
    }
  } catch (e) {
    errors.push(`Failed to read CSV: ${String(e)}`);
  }

  return { count, errors };
}
