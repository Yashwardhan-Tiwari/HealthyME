import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { MealSlot, MealWindowConfig } from '../types';
import { formatDateISO, isDateInRange, parseTimeToMinutes } from './dates';
import { db } from '../db';

const SLOT_OFFSET: Record<MealSlot, number> = {
  breakfast: 1,
  lunch: 2,
  dinner: 3,
  extra: 4
};

function notificationIdsFor(date: string, slot: MealSlot): { endId: number; finalId: number } {
  // Deterministic 32-bit safe integer IDs per day + meal slot
  const dayCode = Number(date.replace(/-/g, '').slice(2)); // YYMMDD e.g. 261228
  const base = (dayCode * 10 + SLOT_OFFSET[slot]) * 10;
  return {
    endId: base + 1,
    finalId: base + 2
  };
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return true;
    const req = await LocalNotifications.requestPermissions();
    return req.display === 'granted';
  } catch {
    return false;
  }
}

export async function cancelMealNotificationsForDate(date: string, slot: MealSlot): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const { endId, finalId } = notificationIdsFor(date, slot);
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: endId }, { id: finalId }]
    });
  } catch {
    // No-op if not scheduled
  }
}

export async function scheduleTodayMealNotifications(
  windows: MealWindowConfig[],
  date: string = formatDateISO()
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const granted = await ensureNotificationPermission();
  if (!granted) return;

  // Never schedule reminders during a holiday/home date range
  const holidays = await db.holidayRanges.toArray();
  const isHoliday = holidays.some((h) => isDateInRange(date, h.startDate, h.endDate));
  if (isHoliday) {
    for (const w of windows) {
      await cancelMealNotificationsForDate(date, w.slot);
    }
    return;
  }

  const now = new Date();
  const [y, m, d] = date.split('-').map(Number);

  const toSchedule: {
    id: number;
    title: string;
    body: string;
    schedule: { at: Date; allowWhileIdle: boolean };
    extra: { slot: MealSlot; date: string; stage: 'end' | 'final' };
  }[] = [];

  for (const w of windows) {
    if (!w.notificationsEnabled) {
      await cancelMealNotificationsForDate(date, w.slot);
      continue;
    }

    // If any single dish is already logged for this meal, auto-cancel both notifications
    const loggedCount = await db.mealDishLogs.where('[date+slot]').equals([date, w.slot]).count();
    if (loggedCount > 0) {
      await cancelMealNotificationsForDate(date, w.slot);
      continue;
    }

    const { endId, finalId } = notificationIdsFor(date, w.slot);
    const endMinutes = parseTimeToMinutes(w.end);
    const endAt = new Date(y, m - 1, d, Math.floor(endMinutes / 60), endMinutes % 60, 0);
    const finalAt = new Date(endAt.getTime() + w.finalCheckMinutesAfterEnd * 60 * 1000);

    // Stage 1: Meal End (e.g., 21:30)
    if (endAt.getTime() > now.getTime()) {
      toSchedule.push({
        id: endId,
        title: `${w.label} ended — log what you had`,
        body: `Tap to open straight to ${w.label} dish rows.`,
        schedule: { at: endAt, allowWhileIdle: true },
        extra: { slot: w.slot, date, stage: 'end' }
      });
    }

    // Stage 2: Final Check (e.g., 23:00)
    if (finalAt.getTime() > now.getTime()) {
      toSchedule.push({
        id: finalId,
        title: `Still nothing logged for ${w.label}`,
        body: `Quick 1-tap check before the day wraps up.`,
        schedule: { at: finalAt, allowWhileIdle: true },
        extra: { slot: w.slot, date, stage: 'final' }
      });
    }
  }

  if (toSchedule.length > 0) {
    try {
      await LocalNotifications.schedule({ notifications: toSchedule });
    } catch {
      // Ignore scheduling failures gracefully on unsupported devices
    }
  }
}

export function registerNotificationTapListener(
  onOpenMeal: (slot: MealSlot, date?: string) => void
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let removeFn: (() => void) | undefined;

  LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    const extra = event.notification.extra as { slot?: MealSlot; date?: string } | undefined;
    if (extra?.slot) {
      onOpenMeal(extra.slot, extra.date);
    }
  })
    .then((handle) => {
      removeFn = () => {
        handle.remove();
      };
    })
    .catch(() => {});

  return () => {
    removeFn?.();
  };
}
