/** Date-only helpers. Dates travel as 'YYYY-MM-DD' in the local calendar. */
export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromIsoDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now);
}

export function isOverdue(dueDate: string | null, done: boolean, today = todayIso()): boolean {
  return !!dueDate && !done && dueDate < today;
}

const formatter = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' });
export function formatDate(value: string | null | undefined): string {
  const d = fromIsoDate(value);
  return d ? formatter.format(d) : '';
}
