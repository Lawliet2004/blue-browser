const CHARS = {
  uppercase: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  lowercase: 'abcdefghijkmnpqrstuvwxyz',
  digits: '23456789',
  symbols: '!@#$%^&*()-_=+',
} as const;

export function generateSecurePassword(length = 20): string {
  const all = Object.values(CHARS).join('');
  const array = new Uint32Array(length);
  crypto.getRandomValues(array);
  const pw: string[] = Object.values(CHARS).map((s) => s[array[0] % s.length]);
  let idx = 4;
  while (pw.length < length) {
    pw.push(all[array[idx] % all.length]);
    idx++;
  }
  for (let i = pw.length - 1; i > 0; i--) {
    const j = array[i] % (i + 1);
    [pw[i], pw[j]] = [pw[j], pw[i]];
  }
  return pw.join('');
}

export function passwordStrength(pw: string): 'weak' | 'fair' | 'strong' | 'very-strong' {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 2) return 'weak';
  if (score <= 4) return 'fair';
  if (score <= 6) return 'strong';
  return 'very-strong';
}
