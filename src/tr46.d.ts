declare module 'tr46' {
  export function toASCII(domain: string, options?: any): string;
  export function toUnicode(domain: string, options?: any): { domain: string; error?: boolean };
}
