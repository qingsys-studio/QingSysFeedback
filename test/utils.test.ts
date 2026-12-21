import { describe, expect, it } from 'vitest';
import {
  computeDedupeHash,
  escapeCsvCell,
  normalizeForDedupe,
  sanitizeNotificationText,
  stripControlChars,
} from '../src/shared/utils';

describe('utils', () => {
  it('normalizeForDedupe collapses whitespace', () => {
    expect(normalizeForDedupe(' Hello \n World ')).toBe('hello world');
  });

  it('dedupe hash is stable', async () => {
    const a = await computeDedupeHash('myledger', 'Same text');
    const b = await computeDedupeHash('myledger', 'same   text');
    expect(a).toBe(b);
  });

  it('stripControlChars keeps newlines', () => {
    expect(stripControlChars('a\u0001b\nc')).toBe('ab\nc');
  });

  it('sanitizeNotificationText truncates to 150 chars', () => {
    const long = 'a'.repeat(200);
    expect(sanitizeNotificationText(long).length).toBe(150);
  });

  it('sanitizeNotificationText removes html', () => {
    expect(sanitizeNotificationText('<b>x</b>')).toBe('x');
  });

  it('escapeCsvCell guards formula injection', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('+cmd')).toBe("'+cmd");
    expect(escapeCsvCell('-3')).toBe("'-3");
    expect(escapeCsvCell('@sum')).toBe("'@sum");
  });
});