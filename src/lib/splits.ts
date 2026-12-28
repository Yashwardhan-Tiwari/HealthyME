import { db } from '../db';
import type {
  AppSettings,
  LoggedExercise,
  Weekday,
  WorkoutSession,
  WorkoutTemplate
} from '../types';
import { getCurrentTimeHHMM, getWeekdayKey } from './dates';

export function sortSplitTemplates(templates: WorkoutTemplate[]): WorkoutTemplate[] {
  return [...templates].sort((a, b) => {
    const oa = a.orderIndex ?? a.id ?? 999;
    const ob = b.orderIndex ?? b.id ?? 999;
    if (oa !== ob) return oa - ob;
    return (a.id ?? 0) - (b.id ?? 0);
  });
}

export interface SuggestedSplitResult {
  template: WorkoutTemplate | null;
  reason: 'in_progress' | 'completed_today' | 'override' | 'weekday' | 'rolling' | 'none';
}

export function getActiveSplitForDate(
  templates: WorkoutTemplate[],
  sessions: WorkoutSession[],
  settings: AppSettings,
  dateISO: string
): SuggestedSplitResult {
  const sorted = sortSplitTemplates(templates);
  if (sorted.length === 0) return { template: null, reason: 'none' };

  // 1. Active in-progress session always takes priority
  const inProgress = sessions.find((s) => s.status === 'in_progress');
  if (inProgress?.templateId) {
    const tpl = sorted.find((t) => t.id === inProgress.templateId);
    if (tpl) return { template: tpl, reason: 'in_progress' };
  }

  // 2. Manual today-only Switch Split override takes priority (lets user pick a 2nd split same day)
  if (
    settings.activeSplitOverrideDate === dateISO &&
    settings.activeSplitOverrideId !== undefined
  ) {
    const overridden = sorted.find((t) => t.id === settings.activeSplitOverrideId);
    if (overridden) return { template: overridden, reason: 'override' };
  }

  // 3. Bug fix: DO NOT auto-advance to the next split on the same day after completing a workout!
  //    Keep today's completed split clearly marked as 'completed_today' until the next calendar day.
  const completedToday = sessions
    .filter((s) => s.date === dateISO && s.status === 'completed')
    .sort((a, b) => (b.completedAt ?? b.startedAt) - (a.completedAt ?? a.startedAt));

  if (completedToday.length > 0) {
    const lastToday = completedToday[0];
    const tplToday = sorted.find(
      (t) =>
        (lastToday.templateId !== undefined && t.id === lastToday.templateId) ||
        t.name.toLowerCase() === lastToday.templateName.toLowerCase()
    );
    if (tplToday) return { template: tplToday, reason: 'completed_today' };
  }

  const mode = settings.splitMode ?? 'rolling';
  const weekday: Weekday = getWeekdayKey(dateISO);

  // 4. Weekday mode uses optional assignedWeekdays
  if (mode === 'weekday') {
    const assigned = sorted.find((t) => (t.assignedWeekdays ?? []).includes(weekday));
    if (assigned) return { template: assigned, reason: 'weekday' };
  }

  // 5. Rolling Rotation: look at the last completed workout BEFORE this date
  const completedBefore = sessions
    .filter((s) => s.status === 'completed' && s.date < dateISO)
    .sort((a, b) => (b.completedAt ?? b.startedAt) - (a.completedAt ?? a.startedAt));

  if (completedBefore.length > 0) {
    const last = completedBefore[0];
    const lastIdx = sorted.findIndex(
      (t) =>
        (last.templateId !== undefined && t.id === last.templateId) ||
        t.name.toLowerCase() === last.templateName.toLowerCase()
    );
    if (lastIdx >= 0) {
      return { template: sorted[(lastIdx + 1) % sorted.length], reason: 'rolling' };
    }
  }

  // Fallback: weekday match if any, otherwise first split
  const fallbackWeekday = sorted.find((t) => (t.assignedWeekdays ?? []).includes(weekday));
  if (fallbackWeekday) return { template: fallbackWeekday, reason: 'weekday' };

  return { template: sorted[0], reason: 'rolling' };
}

export async function startWorkoutSessionFromTemplate(
  tpl: WorkoutTemplate,
  dateISO: string,
  allSessions: WorkoutSession[],
  allowSecondSession = false
): Promise<number> {
  if (!allowSecondSession) {
    const existingInProgress = allSessions.find((s) => s.status === 'in_progress');
    if (existingInProgress?.id) {
      return existingInProgress.id;
    }
  }

  const completedSessions = allSessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => a.date.localeCompare(b.date));

  const exercises: LoggedExercise[] = tpl.exercises.map((ex) => {
    let lastSets: LoggedExercise['sets'] | undefined;
    for (let i = completedSessions.length - 1; i >= 0; i--) {
      const match = completedSessions[i].exercises.find(
        (e) => e.name.toLowerCase() === ex.name.toLowerCase()
      );
      if (match && match.sets.length > 0) {
        lastSets = match.sets.map((s, idx) => ({
          id: `${ex.id}-s-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          weightKg: s.weightKg,
          reps: s.reps,
          completed: false
        }));
        break;
      }
    }

    return {
      id: `lex-${ex.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      exerciseId: ex.id,
      name: ex.name,
      primaryMuscle: ex.primaryMuscle,
      sets:
        lastSets ??
        Array.from({ length: Math.max(1, ex.targetSets) }).map((_, idx) => ({
          id: `${ex.id}-s-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          weightKg: ex.defaultWeightKg,
          reps: ex.targetReps,
          completed: false
        }))
    };
  });

  const id = await db.workoutSessions.add({
    date: dateISO,
    templateId: tpl.id,
    templateName: tpl.name,
    plannedTime: tpl.plannedTime,
    actualTime: getCurrentTimeHHMM(),
    shifted: false,
    status: 'in_progress',
    estimatedBurnKcal: tpl.estimatedBurnKcal || 250,
    exercises,
    startedAt: Date.now()
  });

  return id;
}
