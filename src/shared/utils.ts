/** Remove control chars except \\n \\r \\t */
export function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13) {
      out += input[i];
      continue;
    }
    if (code < 32 || code === 127) continue;
    out += input[i];
  }
  return out;
}

export function truncate(input: string, maxLen: number): string {
  if (input.length <= maxLen) return input;
  return input.slice(0, maxLen);
}

export function sanitizeContextField(raw: string | null | undefined, maxLen: number): string {
  if (!raw) return '';
  return truncate(stripControlChars(raw.trim()), maxLen);
}

/** Normalize body text for dedupe hashing */
export function normalizeForDedupe(text: string): string {
  return stripControlChars(text)
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function computeDedupeHash(productId: string, content: string): Promise<string> {
  const normalized = normalizeForDedupe(content);
  return sha256Hex(`${productId}|${normalized}`);
}

export async function computeIpHash(ip: string, salt: string): Promise<string> {
  return sha256Hex(`${salt}:${ip}`);
}

const TICKET_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export async function generateTicketCode(now = new Date()): Promise<string> {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += TICKET_CHARS[bytes[i]! % TICKET_CHARS.length];
  }
  return `FB-${y}${m}-${suffix}`;
}

/** Fake ticket for honeypot silent success */
export async function generateFakeTicketCode(): Promise<string> {
  return generateTicketCode();
}

export function escapeCsvCell(value: string): string {
  const needsFormulaGuard = /^[=+\-@\t\r]/;
  let cell = value;
  if (needsFormulaGuard.test(cell)) {
    cell = `'${cell}`;
  }
  if (cell.includes(',') || cell.includes('"') || cell.includes('\n') || cell.includes('\r')) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

/** Strip markdown-ish noise for notifications */
/** ISO 8601 → locale-readable string for UI (exports keep ISO in data attributes). */
export function formatLocalDateTime(iso: string, locale: 'zh' | 'en' = 'zh'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function sanitizeNotificationText(text: string, maxLen = 150): string {
  const plain = stripControlChars(text)
    .replace(/<[^>]*>/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return truncate(plain, maxLen);
}