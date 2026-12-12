// Dates are shown and stored as YYYY-MM-DD everywhere. Slicing the string (instead of going through
// `new Date`) avoids timezone shifts.
export const ymd = (d?: string | null): string => (d ? String(d).slice(0, 10) : '');

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');

function build(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null; // e.g. Feb 30
  return `${y}-${pad(m)}-${pad(d)}`;
}

const monthIndex = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

/**
 * Forgiving date reader. Returns 'YYYY-MM-DD', '' for empty input, or null if it can't be read.
 * Accepts: 2026-09-23, 20260923, 2026/9/23, 2026.09.23, 9/23/2026, 09232026, 23/9/2026 (day is obvious),
 * Sep 23 2026, September 23, 2026, 23 Sep 2026, and ISO timestamps.
 * Ambiguous numeric dates like 3/4/2026 are read as month/day/year.
 */
export function normalizeDate(input?: string | null): string | null {
  const s = (input ?? '').trim();
  if (!s) return '';

  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (m) return build(+m[1], +m[2], +m[3]);

  if (/^\d{8}$/.test(s)) {
    return build(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8)) ?? build(+s.slice(4), +s.slice(0, 2), +s.slice(2, 4));
  }

  const words = s.replace(/,/g, ' ').replace(/(\d)(st|nd|rd|th)\b/gi, '$1').replace(/\s+/g, ' ');
  m = words.match(/^([a-z]{3,9})\.? (\d{1,2}) (\d{4})$/i);            // Sep 23 2026
  if (m && monthIndex(m[1])) return build(+m[3], monthIndex(m[1]), +m[2]);
  m = words.match(/^(\d{1,2}) ([a-z]{3,9})\.? (\d{4})$/i);            // 23 Sep 2026
  if (m && monthIndex(m[2])) return build(+m[3], monthIndex(m[2]), +m[1]);
  m = words.match(/^(\d{4}) ([a-z]{3,9})\.? (\d{1,2})$/i);            // 2026 Sep 23
  if (m && monthIndex(m[2])) return build(+m[1], monthIndex(m[2]), +m[3]);

  const parts = s.split(/[-/.\s]+/);
  if (parts.length === 3 && parts.every(p => /^\d+$/.test(p))) {
    const [a, b, c] = parts;
    if (a.length === 4) return build(+a, +b, +c);                       // y m d
    const year = c.length === 4 ? +c : c.length === 2 ? 2000 + +c : NaN;
    if (!Number.isNaN(year)) {
      // m d y, unless the first number can't be a month (then d m y)
      return +a > 12 ? build(year, +b, +a) : build(year, +a, +b) ?? build(year, +b, +a);
    }
  }
  return null;
}

export const DATE_ERROR = "Couldn't read that date. Try 2026-09-23.";
