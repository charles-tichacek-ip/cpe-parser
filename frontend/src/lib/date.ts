// Dates are shown and edited as YYYY-MM-DD everywhere. Slicing the string (instead of going through
// `new Date`) avoids timezone shifts.
export const ymd = (d?: string | null): string => (d ? String(d).slice(0, 10) : '');

export const isYmd = (d?: string | null): boolean => !d || /^\d{4}-\d{2}-\d{2}$/.test(d);
