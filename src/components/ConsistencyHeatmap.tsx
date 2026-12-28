import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Dumbbell, Flame, Footprints, Beef } from 'lucide-react';
import { db } from '../db';
import type { AppSettings } from '../types';
import { build2027CalendarWeeks, formatDisplayDate } from '../lib/dates';
import { calculateStepBurnKcal } from '../lib/healthConnect';

type FilterMode = 'all' | 'gym' | 'protein' | 'steps';

interface DayStats {
  date: string;
  gymCompleted: boolean;
  cardioCount: number;
  gymTime?: string;
  kcal: number;
  protein: number;
  steps: number;
  burned: number;
  score: number; // 0..3
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface ConsistencyHeatmapProps {
  settings: AppSettings;
}

export function ConsistencyHeatmap({ settings }: ConsistencyHeatmapProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [includeDec2026, setIncludeDec2026] = useState<boolean>(true);
  const [selectedDay, setSelectedDay] = useState<DayStats | null>(null);

  const rangeStart = includeDec2026 ? '2026-12-01' : '2027-01-01';
  const rangeEnd = '2027-12-31';

  const logs = useLiveQuery(
    () => db.mealDishLogs.where('date').between(rangeStart, rangeEnd, true, true).toArray(),
    [rangeStart, rangeEnd]
  );
  const sessions = useLiveQuery(
    () => db.workoutSessions.where('date').between(rangeStart, rangeEnd, true, true).toArray(),
    [rangeStart, rangeEnd]
  );
  const cardio = useLiveQuery(
    () => db.cardioSessions.where('date').between(rangeStart, rangeEnd, true, true).toArray(),
    [rangeStart, rangeEnd]
  );
  const activity = useLiveQuery(
    () => db.dailyActivity.where('date').between(rangeStart, rangeEnd, true, true).toArray(),
    [rangeStart, rangeEnd]
  );

  const weeks = useMemo(() => build2027CalendarWeeks(includeDec2026), [includeDec2026]);

  const monthLabels = useMemo(() => {
    const labels: { weekIndex: number; text: string }[] = [];
    let lastKey = '';
    weeks.forEach((week, wi) => {
      const firstValid = week.find(Boolean);
      if (!firstValid) return;
      const ym = firstValid.slice(0, 7); // YYYY-MM
      if (ym !== lastKey) {
        lastKey = ym;
        const m = Number(firstValid.slice(5, 7)) - 1;
        labels.push({
          weekIndex: wi,
          text: firstValid.startsWith('2026-12') ? "Dec'26" : MONTH_SHORT[m]
        });
      }
    });
    return labels;
  }, [weeks]);

  const statsMap = useMemo(() => {
    const map = new Map<string, DayStats>();
    const ensure = (date: string): DayStats => {
      let s = map.get(date);
      if (!s) {
        s = {
          date,
          gymCompleted: false,
          cardioCount: 0,
          kcal: 0,
          protein: 0,
          steps: 0,
          burned: 0,
          score: 0
        };
        map.set(date, s);
      }
      return s;
    };

    for (const l of logs ?? []) {
      const s = ensure(l.date);
      s.kcal += l.kcal;
      s.protein += l.protein;
    }
    for (const w of sessions ?? []) {
      if (w.status === 'completed') {
        const s = ensure(w.date);
        s.gymCompleted = true;
        s.gymTime = w.actualTime || w.plannedTime;
        s.burned += w.estimatedBurnKcal;
      }
    }
    for (const c of cardio ?? []) {
      const s = ensure(c.date);
      s.cardioCount += 1;
      s.gymCompleted = true;
      s.gymTime = s.gymTime || c.time;
      s.burned += c.estimatedBurnKcal;
    }
    for (const a of activity ?? []) {
      const s = ensure(a.date);
      s.steps = a.steps;
      s.burned += calculateStepBurnKcal(a.steps, settings.kcalPerStep);
    }

    for (const s of map.values()) {
      const proteinHit = s.protein >= settings.dailyProteinTarget * 0.85;
      const stepsHit = s.steps >= settings.dailyStepGoal * 0.8;
      s.score = (s.gymCompleted ? 1 : 0) + (proteinHit ? 1 : 0) + (stepsHit ? 1 : 0);
    }
    return map;
  }, [
    logs,
    sessions,
    cardio,
    activity,
    settings.dailyProteinTarget,
    settings.dailyStepGoal,
    settings.kcalPerStep
  ]);

  // Personalized color palette synced to theme OR per-filter accent colors
  const palette = useMemo(() => {
    const mode = settings.heatmapColorMode ?? 'theme';
    if (mode === 'theme') {
      return {
        1: 'color-mix(in srgb, var(--color-primary) 30%, var(--color-surface-2))',
        2: 'color-mix(in srgb, var(--color-primary) 62%, var(--color-surface-2))',
        3: 'var(--color-primary)'
      };
    }
    const base =
      filter === 'gym'
        ? '#34d399'
        : filter === 'protein'
        ? '#38bdf8'
        : filter === 'steps'
        ? '#fb923c'
        : '#a78bfa';
    return {
      1: `color-mix(in srgb, ${base} 32%, var(--color-surface-2))`,
      2: `color-mix(in srgb, ${base} 66%, var(--color-surface-2))`,
      3: base
    };
  }, [settings.heatmapColorMode, filter]);

  function getCellColor(date: string): string {
    const s = statsMap.get(date);
    if (!s) return 'var(--color-surface-2)';

    if (filter === 'gym') {
      if (s.gymCompleted && s.cardioCount > 0) return palette[3];
      if (s.gymCompleted) return palette[2];
      return 'var(--color-surface-2)';
    }
    if (filter === 'protein') {
      if (s.protein >= settings.dailyProteinTarget) return palette[3];
      if (s.protein >= settings.dailyProteinTarget * 0.6) return palette[2];
      if (s.protein > 0) return palette[1];
      return 'var(--color-surface-2)';
    }
    if (filter === 'steps') {
      if (s.steps >= settings.dailyStepGoal) return palette[3];
      if (s.steps >= settings.dailyStepGoal * 0.5) return palette[2];
      if (s.steps > 0) return palette[1];
      return 'var(--color-surface-2)';
    }

    if (s.score >= 3) return palette[3];
    if (s.score === 2) return palette[2];
    if (s.score === 1 || s.kcal > 0 || s.protein > 0) return palette[1];
    return 'var(--color-surface-2)';
  }

  const totalActiveDays = useMemo(() => {
    let count = 0;
    for (const s of statsMap.values()) {
      if (s.score > 0 || s.gymCompleted || s.protein > 0 || s.steps > 0) count++;
    }
    return count;
  }, [statsMap]);

  return (
    <div className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">
            {includeDec2026 ? "Dec '26 – 2027" : '2027'} Consistency Heatmap
          </h3>
          <p className="text-[11px] text-muted">
            <strong className="text-text">{totalActiveDays}</strong> active day
            {totalActiveDays === 1 ? '' : 's'} logged
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-0.5 rounded-xl bg-surface-2 p-1">
            {(['all', 'gym', 'protein', 'steps'] as FilterMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setFilter(mode)}
                className={`rounded-lg px-2 py-1 text-[10px] font-semibold capitalize transition ${
                  filter === mode ? 'bg-primary text-bg' : 'text-muted hover:text-text'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
          <button
            onClick={() =>
              db.settings.update(1, {
                heatmapColorMode:
                  (settings.heatmapColorMode ?? 'theme') === 'theme' ? 'custom' : 'theme'
              })
            }
            className="rounded-xl border border-border bg-surface-2 px-2 py-1 text-[10px] font-semibold text-muted hover:text-text"
            title="Toggle heatmap color mode"
          >
            {(settings.heatmapColorMode ?? 'theme') === 'theme' ? 'Theme' : 'Per-Filter'}
          </button>
          <button
            onClick={() => setIncludeDec2026((v) => !v)}
            className="rounded-xl border border-border bg-surface-2 px-2 py-1 text-[10px] font-semibold text-muted hover:text-text"
          >
            {includeDec2026 ? '2027 Only' : "+ Dec'26"}
          </button>
        </div>
      </div>

      {/* Horizontal scrollable grid with month labels */}
      <div className="mt-3 overflow-x-auto pb-1">
        <div className="inline-block">
          {/* Month Labels Row */}
          <div className="relative mb-1 h-3.5" style={{ width: `${weeks.length * 14}px` }}>
            {monthLabels.map((ml) => (
              <span
                key={`${ml.weekIndex}-${ml.text}`}
                className="absolute top-0 text-[9px] font-medium text-muted"
                style={{ left: `${ml.weekIndex * 14}px` }}
              >
                {ml.text}
              </span>
            ))}
          </div>

          <div className="inline-flex gap-[3px]">
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-[3px]">
                {week.map((dateStr, di) =>
                  dateStr ? (
                    <button
                      key={dateStr}
                      onClick={() =>
                        setSelectedDay(
                          statsMap.get(dateStr) ?? {
                            date: dateStr,
                            gymCompleted: false,
                            cardioCount: 0,
                            kcal: 0,
                            protein: 0,
                            steps: 0,
                            burned: 0,
                            score: 0
                          }
                        )
                      }
                      title={dateStr}
                      style={{ backgroundColor: getCellColor(dateStr) }}
                      className="h-[11px] w-[11px] rounded-[2.5px] transition hover:scale-125"
                    />
                  ) : (
                    <span key={`empty-${wi}-${di}`} className="h-[11px] w-[11px]" />
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-muted">
        <span>Less</span>
        <span className="h-2.5 w-2.5 rounded-[2px] bg-surface-2" />
        <span className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: palette[1] }} />
        <span className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: palette[2] }} />
        <span className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: palette[3] }} />
        <span>More</span>
      </div>

      {/* Tap-to-inspect drawer */}
      <AnimatePresence>
        {selectedDay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
            onClick={() => setSelectedDay(null)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-border bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold">{formatDisplayDate(selectedDay.date)}</h4>
                  <p className="font-mono text-[11px] text-muted">{selectedDay.date}</p>
                </div>
                <button onClick={() => setSelectedDay(null)} className="text-muted hover:text-text">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="flex items-center gap-1 text-muted">
                    <Dumbbell className="h-3.5 w-3.5 text-primary" /> Gym / Cardio
                  </span>
                  <p className="mt-1 font-semibold">
                    {selectedDay.gymCompleted
                      ? `Done${selectedDay.gymTime ? ` · ${selectedDay.gymTime}` : ''}${
                          selectedDay.cardioCount > 0 ? ` (+${selectedDay.cardioCount} cardio)` : ''
                        }`
                      : 'Not logged'}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="flex items-center gap-1 text-muted">
                    <Beef className="h-3.5 w-3.5 text-primary" /> Protein
                  </span>
                  <p className="mt-1 font-semibold tabular-nums">
                    {Math.round(selectedDay.protein)}g
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="flex items-center gap-1 text-muted">
                    <Footprints className="h-3.5 w-3.5 text-accent" /> Steps
                  </span>
                  <p className="mt-1 font-semibold tabular-nums">
                    {selectedDay.steps.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                  <span className="flex items-center gap-1 text-muted">
                    <Flame className="h-3.5 w-3.5 text-warning" /> Intake / Burn
                  </span>
                  <p className="mt-1 font-semibold tabular-nums">
                    {Math.round(selectedDay.kcal)} / {Math.round(selectedDay.burned)}
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
