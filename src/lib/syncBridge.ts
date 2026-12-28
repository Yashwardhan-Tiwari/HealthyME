import { db, DEFAULT_SETTINGS } from '../db';
import type { PersonalOSSyncRecord } from '../types';
import { formatDateISO } from './dates';
import { calculateStepBurnKcal } from './healthConnect';

export async function buildPersonalOSSyncRecord(
  date: string = formatDateISO()
): Promise<PersonalOSSyncRecord> {
  const settings = (await db.settings.get(1)) ?? DEFAULT_SETTINGS;
  const logs = await db.mealDishLogs.where('date').equals(date).toArray();
  const sessions = await db.workoutSessions.where('date').equals(date).toArray();
  const cardio = await db.cardioSessions.where('date').equals(date).toArray();
  const activity = await db.dailyActivity.where('date').equals(date).first();
  const bw = await db.bodyWeight.where('date').equals(date).first();

  const caloriesConsumed = Math.round(logs.reduce((acc, l) => acc + l.kcal, 0));
  const proteinGrams = Math.round(logs.reduce((acc, l) => acc + l.protein, 0));
  const completedSession = sessions.find((s) => s.status === 'completed');
  const activeOrPlanned = completedSession ?? sessions[0];
  const steps = activity?.steps ?? 0;
  const stepBurn = calculateStepBurnKcal(steps, settings.kcalPerStep);
  const gymBurn = sessions.reduce(
    (sum, s) => sum + (s.status === 'completed' ? s.estimatedBurnKcal : 0),
    0
  );
  const cardioBurn = cardio.reduce((sum, c) => sum + c.estimatedBurnKcal, 0);

  return {
    date,
    gymCompleted: Boolean(completedSession) || cardio.length > 0,
    gymPlannedTime: activeOrPlanned?.plannedTime ?? settings.defaultGymPlannedTime,
    gymActualTime: completedSession?.actualTime,
    steps,
    caloriesConsumed,
    caloriesBurned: stepBurn + gymBurn + cardioBurn,
    proteinGrams,
    weightKg: bw?.weightKg
  };
}

export async function generatePersonalOSSnapshotBundle(): Promise<{
  schema: 'personal-os-physique-bridge/v1';
  generatedAt: string;
  records: PersonalOSSyncRecord[];
}> {
  const allDates = new Set<string>();
  allDates.add(formatDateISO());
  (await db.mealDishLogs.toArray()).forEach((l) => allDates.add(l.date));
  (await db.workoutSessions.toArray()).forEach((s) => allDates.add(s.date));
  (await db.dailyActivity.toArray()).forEach((a) => allDates.add(a.date));
  (await db.bodyWeight.toArray()).forEach((w) => allDates.add(w.date));

  const sortedDates = Array.from(allDates).sort();
  const records: PersonalOSSyncRecord[] = [];
  for (const d of sortedDates) {
    records.push(await buildPersonalOSSyncRecord(d));
  }

  return {
    schema: 'personal-os-physique-bridge/v1',
    generatedAt: new Date().toISOString(),
    records
  };
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportFullBackupJSON(): Promise<void> {
  const backup = {
    app: 'healthyme',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: {
      messMenu: await db.messMenu.toArray(),
      monthlyMessMenu: await db.monthlyMessMenu.toArray(),
      mealDishLogs: await db.mealDishLogs.toArray(),
      substitutions: await db.substitutions.toArray(),
      holidayRanges: await db.holidayRanges.toArray(),
      quickFoods: await db.quickFoods.toArray(),
      muscleGroups: await db.muscleGroups.toArray(),
      exerciseLibrary: await db.exerciseLibrary.toArray(),
      workoutTemplates: await db.workoutTemplates.toArray(),
      workoutSessions: await db.workoutSessions.toArray(),
      cardioSessions: await db.cardioSessions.toArray(),
      bodyWeight: await db.bodyWeight.toArray(),
      bloodMarkers: await db.bloodMarkers.toArray(),
      bloodEntries: await db.bloodEntries.toArray(),
      dailyActivity: await db.dailyActivity.toArray(),
      settings: await db.settings.toArray()
    }
  };
  triggerFileDownload(
    JSON.stringify(backup, null, 2),
    `healthyme-backup-${formatDateISO()}.json`,
    'application/json'
  );
}

export async function exportLogsCSV(): Promise<void> {
  const logs = await db.mealDishLogs.orderBy('date').toArray();
  const header = ['date', 'slot', 'name', 'servings', 'unit', 'kcal', 'protein', 'carbs', 'fat', 'source'];
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = logs.map((l) =>
    [l.date, l.slot, l.name, l.servings, l.unit, l.kcal, l.protein, l.carbs, l.fat, l.source]
      .map(escape)
      .join(',')
  );
  triggerFileDownload(
    [header.join(','), ...rows].join('\n'),
    `physique-meal-logs-${formatDateISO()}.csv`,
    'text/csv'
  );
}

/**
 * Duplicate-safe restore from exported JSON backup.
 */
export async function importBackupJSONSafe(rawJson: string): Promise<{ added: number; skipped: number }> {
  const parsed = JSON.parse(rawJson);
  const data = parsed.data ?? parsed;
  let added = 0;
  let skipped = 0;

  if (Array.isArray(data.messMenu)) {
    for (const item of data.messMenu) {
      const existing = await db.messMenu.where('[weekday+slot]').equals([item.weekday, item.slot]).first();
      if (!existing) {
        const { id: _id, ...rest } = item;
        await db.messMenu.add(rest);
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.mealDishLogs)) {
    const existingAll = await db.mealDishLogs.toArray();
    const sigs = new Set(existingAll.map((l) => `${l.date}|${l.slot}|${l.dishId}|${l.loggedAt}`));
    for (const item of data.mealDishLogs) {
      const sig = `${item.date}|${item.slot}|${item.dishId}|${item.loggedAt}`;
      if (!sigs.has(sig)) {
        const { id: _id, ...rest } = item;
        await db.mealDishLogs.add(rest);
        sigs.add(sig);
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.substitutions)) {
    const existingAll = await db.substitutions.toArray();
    const sigs = new Set(existingAll.map((s) => `${s.date}|${s.slot}|${s.originalDishId}`));
    for (const item of data.substitutions) {
      const sig = `${item.date}|${item.slot}|${item.originalDishId}`;
      if (!sigs.has(sig)) {
        const { id: _id, ...rest } = item;
        await db.substitutions.add(rest);
        sigs.add(sig);
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.holidayRanges)) {
    const existingAll = await db.holidayRanges.toArray();
    const sigs = new Set(existingAll.map((h) => `${h.startDate}|${h.endDate}`));
    for (const item of data.holidayRanges) {
      const sig = `${item.startDate}|${item.endDate}`;
      if (!sigs.has(sig)) {
        const { id: _id, ...rest } = item;
        await db.holidayRanges.add(rest);
        sigs.add(sig);
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.quickFoods)) {
    const existingAll = await db.quickFoods.toArray();
    const names = new Set(existingAll.map((q) => q.name.toLowerCase()));
    for (const item of data.quickFoods) {
      if (!names.has(String(item.name).toLowerCase())) {
        const { id: _id, ...rest } = item;
        await db.quickFoods.add(rest);
        names.add(String(item.name).toLowerCase());
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.workoutTemplates)) {
    const existingAll = await db.workoutTemplates.toArray();
    const names = new Set(existingAll.map((t) => t.name.toLowerCase()));
    for (const item of data.workoutTemplates) {
      if (!names.has(String(item.name).toLowerCase())) {
        const { id: _id, ...rest } = item;
        await db.workoutTemplates.add(rest);
        names.add(String(item.name).toLowerCase());
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.workoutSessions)) {
    const existingAll = await db.workoutSessions.toArray();
    const sigs = new Set(existingAll.map((s) => `${s.date}|${s.startedAt}`));
    for (const item of data.workoutSessions) {
      const sig = `${item.date}|${item.startedAt}`;
      if (!sigs.has(sig)) {
        const { id: _id, ...rest } = item;
        await db.workoutSessions.add(rest);
        sigs.add(sig);
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.bodyWeight)) {
    for (const item of data.bodyWeight) {
      const existing = await db.bodyWeight.where('date').equals(item.date).first();
      if (!existing) {
        const { id: _id, ...rest } = item;
        await db.bodyWeight.add(rest);
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.bloodMarkers)) {
    for (const item of data.bloodMarkers) {
      const existing = await db.bloodMarkers.where('key').equals(item.key).first();
      if (!existing) {
        const { id: _id, ...rest } = item;
        await db.bloodMarkers.add(rest);
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.bloodEntries)) {
    const existingAll = await db.bloodEntries.toArray();
    const sigs = new Set(existingAll.map((e) => `${e.markerKey}|${e.date}|${e.value}`));
    for (const item of data.bloodEntries) {
      const sig = `${item.markerKey}|${item.date}|${item.value}`;
      if (!sigs.has(sig)) {
        const { id: _id, ...rest } = item;
        await db.bloodEntries.add(rest);
        sigs.add(sig);
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.dailyActivity)) {
    for (const item of data.dailyActivity) {
      const existing = await db.dailyActivity.where('date').equals(item.date).first();
      if (!existing) {
        const { id: _id, ...rest } = item;
        await db.dailyActivity.add(rest);
        added++;
      } else {
        skipped++;
      }
    }
  }

  if (Array.isArray(data.settings) && data.settings.length > 0) {
    await db.settings.put({ ...DEFAULT_SETTINGS, ...data.settings[0], id: 1 });
  }

  return { added, skipped };
}
