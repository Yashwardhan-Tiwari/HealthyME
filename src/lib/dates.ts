import type { MealSlot, MealWindowConfig, Weekday } from '../types';

export const WEEKDAYS: { key: Weekday; label: string; short: string }[] = [
  { key: 'mon', label: 'Monday', short: 'Mon' },
  { key: 'tue', label: 'Tuesday', short: 'Tue' },
  { key: 'wed', label: 'Wednesday', short: 'Wed' },
  { key: 'thu', label: 'Thursday', short: 'Thu' },
  { key: 'fri', label: 'Friday', short: 'Fri' },
  { key: 'sat', label: 'Saturday', short: 'Sat' },
  { key: 'sun', label: 'Sunday', short: 'Sun' }
];

export const MEAL_SLOTS: { slot: MealSlot; label: string }[] = [
  { slot: 'breakfast', label: 'Breakfast' },
  { slot: 'lunch', label: 'Lunch' },
  { slot: 'dinner', label: 'Dinner' },
  { slot: 'extra', label: 'Extra' }
];

export function formatDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateISO(dt);
}

export function getWeekdayKey(isoDate: string): Weekday {
  const [y, m, d] = isoDate.split('-').map(Number);
  const jsDay = new Date(y, m - 1, d).getDay(); // 0=Sun..6=Sat
  const map: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[jsDay];
}

export function formatDisplayDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function getMealWindowState(
  windowCfg: MealWindowConfig,
  now: Date = new Date()
): 'upcoming' | 'active' | 'passed' {
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = parseTimeToMinutes(windowCfg.start);
  const end = parseTimeToMinutes(windowCfg.end);
  if (cur < start) return 'upcoming';
  if (cur <= end) return 'active';
  return 'passed';
}

export function getActiveOrNextMealSlot(
  windows: MealWindowConfig[],
  now: Date = new Date()
): MealSlot {
  const scheduled = windows.filter((w) => w.slot !== 'extra');
  for (const w of scheduled) {
    if (getMealWindowState(w, now) === 'active') return w.slot;
  }
  const cur = now.getHours() * 60 + now.getMinutes();
  const upcoming = scheduled.find((w) => parseTimeToMinutes(w.start) > cur);
  if (upcoming) return upcoming.slot;
  return scheduled[scheduled.length - 1]?.slot ?? 'dinner';
}

export function isDateInRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

export function build2027CalendarWeeks(includeDec2026 = false): (string | null)[][] {
  const start = includeDec2026 ? new Date(2026, 11, 1) : new Date(2027, 0, 1);
  const end = new Date(2027, 11, 31);
  const weeks: (string | null)[][] = [];
  let currentWeek: (string | null)[] = [];

  const jsDayToMonIdx = (d: number) => (d + 6) % 7;
  const leadingNulls = jsDayToMonIdx(start.getDay());
  for (let i = 0; i < leadingNulls; i++) {
    currentWeek.push(null);
  }

  const cursor = new Date(start);
  while (cursor <= end) {
    currentWeek.push(formatDateISO(cursor));
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) {
      currentWeek.push(null);
    }
    weeks.push(currentWeek);
  }

  return weeks;
}
