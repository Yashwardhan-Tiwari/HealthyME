import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Award,
  Check,
  Clock,
  Dumbbell,
  Flame,
  Footprints,
  Pencil,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import { db } from '../db';
import type {
  AppSettings,
  CardioSession,
  ExerciseTemplate,
  MuscleGroup,
  Weekday,
  WorkoutSession,
  WorkoutTemplate
} from '../types';
import { WEEKDAYS, addDaysISO, formatDateISO, getCurrentTimeHHMM } from '../lib/dates';
import {
  getActiveSplitForDate,
  sortSplitTemplates,
  startWorkoutSessionFromTemplate
} from '../lib/splits';
import { ConsistencyHeatmap } from './ConsistencyHeatmap';

interface GymLoggerProps {
  settings: AppSettings;
}

export function GymLogger({ settings }: GymLoggerProps) {
  const todayISO = formatDateISO();
  const plateStep = settings.plateIncrementKg || 2.5;

  const templates = useLiveQuery(() => db.workoutTemplates.toArray(), []);
  const sessions = useLiveQuery(() => db.workoutSessions.toArray(), []);
  const cardioSessions = useLiveQuery(() => db.cardioSessions.toArray(), []);
  const bodyWeights = useLiveQuery(() => db.bodyWeight.orderBy('date').toArray(), []);
  const muscleGroups = useLiveQuery(() => db.muscleGroups.toArray(), []);
  const exerciseLibrary = useLiveQuery(() => db.exerciseLibrary.orderBy('name').toArray(), []);

  // Split template editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTplId, setEditingTplId] = useState<number | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplTime, setTplTime] = useState(settings.defaultGymPlannedTime || '06:30');
  const [tplBurn, setTplBurn] = useState('260');
  const [tplWeekdays, setTplWeekdays] = useState<Weekday[]>([]);
  const [tplExercises, setTplExercises] = useState<ExerciseTemplate[]>([]);
  const [newTplExName, setNewTplExName] = useState('');
  const [newTplExMuscle, setNewTplExMuscle] = useState('chest');

  // Today-only session exercise controls
  const [addTodayExName, setAddTodayExName] = useState('');
  const [swapExIdx, setSwapExIdx] = useState<number | null>(null);
  const [swapExName, setSwapExName] = useState('');

  // Add Session / Cardio modal
  const [addSessionModalOpen, setAddSessionModalOpen] = useState(false);
  const [cardioType, setCardioType] = useState<CardioSession['type']>('running');
  const [cardioLabel, setCardioLabel] = useState('Morning Run');
  const [cardioDistance, setCardioDistance] = useState('3.0');
  const [cardioDuration, setCardioDuration] = useState('25');
  const [cardioBurn, setCardioBurn] = useState('220');
  const [cardioTime, setCardioTime] = useState(() => getCurrentTimeHHMM());

  const [bwInput, setBwInput] = useState(String(settings.weightKg));
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [selectedExerciseChart, setSelectedExerciseChart] = useState<string>('');

  const muscleMap = useMemo(() => {
    const m = new Map<string, MuscleGroup>();
    for (const mg of muscleGroups ?? []) m.set(mg.key, mg);
    return m;
  }, [muscleGroups]);

  const sortedTemplates = useMemo(
    () => sortSplitTemplates(templates ?? []),
    [templates]
  );

  const activeSplitInfo = useMemo(
    () => getActiveSplitForDate(sortedTemplates, sessions ?? [], settings, todayISO),
    [sortedTemplates, sessions, settings, todayISO]
  );

  const activeSession = useMemo(
    () => (sessions ?? []).find((s) => s.status === 'in_progress'),
    [sessions]
  );

  const completedSessions = useMemo(
    () =>
      (sessions ?? [])
        .filter((s) => s.status === 'completed')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [sessions]
  );

  const todayCardio = useMemo(
    () => (cardioSessions ?? []).filter((c) => c.date === todayISO),
    [cardioSessions, todayISO]
  );

  const todayRescheduled = useMemo(
    () => (sessions ?? []).find((s) => s.date === todayISO && s.status === 'rescheduled'),
    [sessions, todayISO]
  );

  // Active streak (consecutive days with a completed gym or cardio session ending today or yesterday)
  const activeStreak = useMemo(() => {
    const dates = new Set<string>();
    completedSessions.forEach((s) => dates.add(s.date));
    (cardioSessions ?? []).forEach((c) => dates.add(c.date));
    let streak = 0;
    let cursor = todayISO;
    if (!dates.has(cursor)) {
      cursor = addDaysISO(cursor, -1);
    }
    while (dates.has(cursor)) {
      streak++;
      cursor = addDaysISO(cursor, -1);
    }
    return streak;
  }, [completedSessions, cardioSessions, todayISO]);

  function getMuscleBadge(muscleKey?: string) {
    if (!muscleKey) return null;
    const mg = muscleMap.get(muscleKey);
    if (!mg) return null;
    return (
      <span
        key={mg.key}
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
        style={{
          backgroundColor: `${mg.color}22`,
          color: mg.color,
          border: `1px solid ${mg.color}44`
        }}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: mg.color }} />
        {mg.name}
      </span>
    );
  }

  function getTemplateMuscles(tpl: WorkoutTemplate): string[] {
    if (tpl.primaryMuscles && tpl.primaryMuscles.length > 0) return tpl.primaryMuscles;
    const seen = new Set<string>();
    tpl.exercises.forEach((e) => {
      if (e.primaryMuscle) seen.add(e.primaryMuscle);
    });
    return Array.from(seen);
  }

  function openNewSplitEditor() {
    setEditingTplId(null);
    setTplName('');
    setTplTime(settings.defaultGymPlannedTime || '06:30');
    setTplBurn('260');
    setTplWeekdays([]);
    setTplExercises([]);
    setNewTplExName('');
    setEditorOpen(true);
  }

  function openEditSplitEditor(tpl: WorkoutTemplate) {
    setEditingTplId(tpl.id ?? null);
    setTplName(tpl.name);
    setTplTime(tpl.plannedTime);
    setTplBurn(String(tpl.estimatedBurnKcal || 260));
    setTplWeekdays([...(tpl.assignedWeekdays ?? [])]);
    setTplExercises(tpl.exercises.map((e) => ({ ...e })));
    setNewTplExName('');
    setEditorOpen(true);
  }

  function toggleEditorWeekday(day: Weekday) {
    setTplWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }

  function addExerciseToEditor(overrideName?: string, overrideMuscle?: string) {
    const name = (overrideName ?? newTplExName).trim();
    if (!name) return;
    const libMatch = (exerciseLibrary ?? []).find(
      (e) => e.name.toLowerCase() === name.toLowerCase()
    );
    setTplExercises((prev) => [
      ...prev,
      {
        id: `ex-${Date.now()}-${prev.length}`,
        name,
        primaryMuscle: overrideMuscle ?? libMatch?.primaryMuscle ?? newTplExMuscle,
        targetSets: 3,
        targetReps: 10,
        defaultWeightKg: 20
      }
    ]);
    setNewTplExName('');
  }

  function moveEditorExercise(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= tplExercises.length) return;
    const next = [...tplExercises];
    [next[idx], next[target]] = [next[target], next[idx]];
    setTplExercises(next);
  }

  async function saveSplitTemplate() {
    if (!tplName.trim() || tplExercises.length === 0) return;
    const primaryMuscles = Array.from(
      new Set(tplExercises.map((e) => e.primaryMuscle).filter(Boolean) as string[])
    );
    const payload: WorkoutTemplate = {
      name: tplName.trim(),
      plannedTime: tplTime,
      estimatedBurnKcal: Math.max(50, Number(tplBurn) || 260),
      assignedWeekdays: tplWeekdays,
      primaryMuscles,
      exercises: tplExercises,
      updatedAt: Date.now()
    };

    if (editingTplId !== null) {
      const existing = sortedTemplates.find((t) => t.id === editingTplId);
      await db.workoutTemplates.put({
        ...payload,
        id: editingTplId,
        orderIndex: existing?.orderIndex
      });
    } else {
      await db.workoutTemplates.add({
        ...payload,
        orderIndex: sortedTemplates.length
      });
    }
    setEditorOpen(false);
  }

  async function reorderSplitTemplate(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= sortedTemplates.length) return;
    const reordered = [...sortedTemplates];
    [reordered[idx], reordered[target]] = [reordered[target], reordered[idx]];
    await Promise.all(
      reordered.map((tpl, orderIndex) =>
        tpl.id ? db.workoutTemplates.update(tpl.id, { orderIndex }) : Promise.resolve()
      )
    );
  }

  async function deleteSplitTemplate(tpl: WorkoutTemplate) {
    if (!tpl.id) return;
    await db.workoutTemplates.delete(tpl.id);
  }

  async function handleStartWorkout(tpl: WorkoutTemplate, allowSecond = false) {
    await startWorkoutSessionFromTemplate(tpl, todayISO, sessions ?? [], allowSecond);
    setAddSessionModalOpen(false);
  }

  async function handleSaveCardio() {
    const durationMin = Math.max(1, Number(cardioDuration) || 20);
    const distanceKm = Number(cardioDistance) > 0 ? Number(cardioDistance) : undefined;
    const estimatedBurnKcal = Math.max(10, Number(cardioBurn) || Math.round(durationMin * 8.5));
    await db.cardioSessions.add({
      date: todayISO,
      type: cardioType,
      label: cardioLabel.trim() || `${cardioType[0].toUpperCase()}${cardioType.slice(1)}`,
      time: cardioTime || getCurrentTimeHHMM(),
      distanceKm,
      durationMin,
      estimatedBurnKcal,
      createdAt: Date.now()
    });
    setAddSessionModalOpen(false);
  }

  // ---- Today-Only Active Session Exercise Controls ----
  async function updateSet(
    session: WorkoutSession,
    exIdx: number,
    setIdx: number,
    patch: Partial<{ weightKg: number; reps: number; completed: boolean }>
  ) {
    if (!session.id) return;
    const nextExercises = session.exercises.map((ex, ei) => {
      if (ei !== exIdx) return ex;
      return {
        ...ex,
        sets: ex.sets.map((st, si) => {
          if (si !== setIdx) return st;
          return {
            ...st,
            ...patch,
            completedAt: patch.completed ? Date.now() : st.completedAt
          };
        })
      };
    });
    await db.workoutSessions.update(session.id, { exercises: nextExercises });
  }

  async function addSetToExercise(session: WorkoutSession, exIdx: number) {
    if (!session.id) return;
    const nextExercises = session.exercises.map((ex, ei) => {
      if (ei !== exIdx) return ex;
      const last = ex.sets[ex.sets.length - 1];
      return {
        ...ex,
        sets: [
          ...ex.sets,
          {
            id: `set-${Date.now()}`,
            weightKg: last?.weightKg ?? 20,
            reps: last?.reps ?? 10,
            completed: false
          }
        ]
      };
    });
    await db.workoutSessions.update(session.id, { exercises: nextExercises });
  }

  async function moveSessionExercise(session: WorkoutSession, idx: number, dir: -1 | 1) {
    if (!session.id) return;
    const target = idx + dir;
    if (target < 0 || target >= session.exercises.length) return;
    const next = [...session.exercises];
    [next[idx], next[target]] = [next[target], next[idx]];
    await db.workoutSessions.update(session.id, { exercises: next });
  }

  async function removeSessionExercise(session: WorkoutSession, idx: number) {
    if (!session.id) return;
    const next = session.exercises.filter((_, i) => i !== idx);
    await db.workoutSessions.update(session.id, { exercises: next });
  }

  async function addExerciseForTodayOnly(session: WorkoutSession) {
    const name = addTodayExName.trim();
    if (!session.id || !name) return;
    const libMatch = (exerciseLibrary ?? []).find(
      (e) => e.name.toLowerCase() === name.toLowerCase()
    );
    const next = [
      ...session.exercises,
      {
        id: `lex-tmp-${Date.now()}`,
        exerciseId: `tmp-${Date.now()}`,
        name,
        primaryMuscle: libMatch?.primaryMuscle,
        sets: Array.from({ length: 3 }).map((_, idx) => ({
          id: `tmp-s-${Date.now()}-${idx}`,
          weightKg: 20,
          reps: 10,
          completed: false
        }))
      }
    ];
    await db.workoutSessions.update(session.id, { exercises: next });
    setAddTodayExName('');
  }

  async function confirmSwapExerciseForTodayOnly(session: WorkoutSession, customName?: string) {
    const name = (customName ?? swapExName).trim();
    if (!session.id || swapExIdx === null || !name) return;
    const libMatch = (exerciseLibrary ?? []).find(
      (e) => e.name.toLowerCase() === name.toLowerCase()
    );
    const next = session.exercises.map((ex, i) =>
      i === swapExIdx
        ? { ...ex, name, primaryMuscle: libMatch?.primaryMuscle ?? ex.primaryMuscle }
        : ex
    );
    await db.workoutSessions.update(session.id, { exercises: next });
    setSwapExIdx(null);
    setSwapExName('');
  }

  async function finishWorkout(session: WorkoutSession) {
    if (!session.id) return;
    await db.workoutSessions.update(session.id, {
      status: 'completed',
      actualTime: session.actualTime || getCurrentTimeHHMM(),
      completedAt: Date.now()
    });
    // Note: intentionally DO NOT auto-advance split override; today's completed split stays shown!
  }

  async function shiftTiming(targetLabel: 'evening' | 'tomorrow') {
    const newDate = targetLabel === 'tomorrow' ? addDaysISO(todayISO, 1) : todayISO;
    const newTime = targetLabel === 'evening' ? '18:00' : settings.defaultGymPlannedTime || '06:30';

    if (activeSession?.id) {
      await db.workoutSessions.update(activeSession.id, {
        date: newDate,
        actualTime: newTime,
        shifted: true,
        status: targetLabel === 'tomorrow' ? 'rescheduled' : 'in_progress'
      });
    } else {
      await db.workoutSessions.add({
        date: newDate,
        templateName: activeSplitInfo.template?.name ?? 'Shifted Gym Slot',
        templateId: activeSplitInfo.template?.id,
        plannedTime: settings.defaultGymPlannedTime || '06:30',
        actualTime: newTime,
        shifted: true,
        status: 'rescheduled',
        estimatedBurnKcal: 250,
        exercises: [],
        startedAt: Date.now()
      });
    }
    setShiftModalOpen(false);
  }

  async function handleLogBodyWeight() {
    const w = Number(bwInput);
    if (!w || w < 20 || w > 250) return;
    const existing = await db.bodyWeight.where('date').equals(todayISO).first();
    if (existing?.id) {
      await db.bodyWeight.update(existing.id, { weightKg: w });
    } else {
      await db.bodyWeight.add({ date: todayISO, weightKg: w, createdAt: Date.now() });
    }
    await db.settings.update(1, { weightKg: w });
  }

  // ---- Chart Series (Aggregated strictly by date YYYY-MM-DD!) ----
  const bwSeries = useMemo(() => {
    return (bodyWeights ?? []).map((b) => ({
      date: b.date.slice(5),
      fullDate: b.date,
      weight: b.weightKg
    }));
  }, [bodyWeights]);

  const bwCurrent = bwSeries[bwSeries.length - 1]?.weight ?? settings.weightKg;
  const bwDelta =
    bwSeries.length >= 2
      ? Math.round((bwSeries[bwSeries.length - 1].weight - bwSeries[bwSeries.length - 2].weight) * 10) / 10
      : 0;

  const allExerciseNames = useMemo(() => {
    const set = new Set<string>();
    for (const s of completedSessions) {
      for (const ex of s.exercises) set.add(ex.name);
    }
    return Array.from(set);
  }, [completedSessions]);

  const activeChartExercise = selectedExerciseChart || allExerciseNames[0] || '';

  const strengthSeries = useMemo(() => {
    if (!activeChartExercise) return [];
    const byDate = new Map<string, { est1RM: number; volume: number }>();
    for (const s of completedSessions) {
      const ex = s.exercises.find((e) => e.name === activeChartExercise);
      if (!ex) continue;
      let best1RM = 0;
      let vol = 0;
      for (const st of ex.sets) {
        if (!st.completed) continue;
        const est = st.weightKg * (1 + st.reps / 30);
        if (est > best1RM) best1RM = est;
        vol += st.weightKg * st.reps;
      }
      if (best1RM <= 0) continue;
      const prev = byDate.get(s.date);
      byDate.set(s.date, {
        est1RM: Math.max(prev?.est1RM ?? 0, Math.round(best1RM * 10) / 10),
        volume: Math.round((prev?.volume ?? 0) + vol)
      });
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([d, v]) => ({ date: d.slice(5), est1RM: v.est1RM, volume: v.volume }));
  }, [completedSessions, activeChartExercise]);

  const bestPR = useMemo(
    () => strengthSeries.reduce((mx, p) => Math.max(mx, p.est1RM), 0),
    [strengthSeries]
  );

  // FIXED: Aggregate workout volume strictly by date (YYYY-MM-DD), excluding 0-volume drafts!
  const volumeSeries = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const s of completedSessions) {
      const vol = s.exercises.reduce(
        (sum, ex) =>
          sum + ex.sets.reduce((ss, st) => ss + (st.completed ? st.weightKg * st.reps : 0), 0),
        0
      );
      if (vol <= 0) continue;
      byDate.set(s.date, (byDate.get(s.date) ?? 0) + Math.round(vol));
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, volume]) => ({ date: date.slice(5), volume }));
  }, [completedSessions]);

  const lastVol = volumeSeries[volumeSeries.length - 1]?.volume ?? 0;
  const volDelta =
    volumeSeries.length >= 2
      ? volumeSeries[volumeSeries.length - 1].volume - volumeSeries[volumeSeries.length - 2].volume
      : 0;

  return (
    <div className="space-y-4 pb-6">
      {/* Header actions: Body Weight + Shift Timing + Add Session/Cardio */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-3xl border border-border bg-surface p-4 shadow-sm">
          <div>
            <span className="text-[11px] text-muted">Body Weight (kg)</span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                value={bwInput}
                onChange={(e) => setBwInput(e.target.value)}
                className="w-20 rounded-xl border border-border bg-surface-2 px-2.5 py-1.5 font-mono text-sm font-semibold tabular-nums outline-none focus:border-primary"
              />
              <button
                onClick={handleLogBodyWeight}
                className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-bg transition active:scale-95"
              >
                Save
              </button>
            </div>
          </div>
          <div className="text-right text-[11px] text-muted">
            <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-success">
              <Flame className="h-3 w-3" /> {activeStreak}d streak
            </span>
            <p className="mt-1 font-mono text-text">±{plateStep} kg step</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-3xl border border-border bg-surface p-4 shadow-sm">
          <div>
            <span className="text-[11px] text-muted">Planned Gym Slot</span>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold tabular-nums">
              <Clock className="h-4 w-4 text-accent" />
              {todayRescheduled?.actualTime ?? activeSession?.actualTime ?? settings.defaultGymPlannedTime}
              {(todayRescheduled?.shifted || activeSession?.shifted) && (
                <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent">
                  Shifted
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => setAddSessionModalOpen(true)}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-bg transition active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" /> Session / Cardio
            </button>
            <button
              onClick={() => setShiftModalOpen(true)}
              className="rounded-xl border border-accent/40 bg-accent/15 px-3 py-1 text-[11px] font-semibold text-accent transition active:scale-95"
            >
              Shift Timing
            </button>
          </div>
        </div>
      </div>

      {/* Today's Cardio / Running Logs */}
      {todayCardio.length > 0 && (
        <div className="rounded-3xl border border-success/40 bg-surface p-4 shadow-sm">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-success">
            <Footprints className="h-3.5 w-3.5" /> Today&apos;s Cardio / Runs
          </h3>
          <div className="mt-2.5 space-y-2">
            {todayCardio.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-2xl border border-border bg-surface-2 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold">{c.label}</span>
                  <span className="ml-2 font-mono text-muted">
                    {c.time} · {c.durationMin}m
                    {c.distanceKm ? ` · ${c.distanceKm} km` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-success">
                    −{c.estimatedBurnKcal} kcal
                  </span>
                  <button
                    onClick={() => c.id && db.cardioSessions.delete(c.id)}
                    className="text-muted hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Unfinished Workout */}
      {activeSession && (
        <div className="rounded-3xl border border-primary/60 bg-surface p-4 shadow-md">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                In Progress · Today-Only Edits
              </span>
              <h3 className="text-base font-bold">{activeSession.templateName}</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => activeSession.id && db.workoutSessions.delete(activeSession.id)}
                className="rounded-xl border border-border p-2 text-muted hover:text-danger"
                title="Discard session"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                onClick={() => finishWorkout(activeSession)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-bg transition active:scale-95"
              >
                <Check className="h-4 w-4" /> Finish
              </button>
            </div>
          </div>

          <div className="mt-3 space-y-4">
            {activeSession.exercises.map((ex, exIdx) => (
              <div key={ex.id} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{ex.name}</span>
                    {getMuscleBadge(ex.primaryMuscle)}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => moveSessionExercise(activeSession, exIdx, -1)}
                      disabled={exIdx === 0}
                      className="rounded-lg bg-surface-2 p-1 text-muted hover:text-text disabled:opacity-30"
                      title="Move up (today only)"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => moveSessionExercise(activeSession, exIdx, 1)}
                      disabled={exIdx === activeSession.exercises.length - 1}
                      className="rounded-lg bg-surface-2 p-1 text-muted hover:text-text disabled:opacity-30"
                      title="Move down (today only)"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => {
                        setSwapExIdx(exIdx);
                        setSwapExName('');
                      }}
                      className="rounded-lg bg-surface-2 p-1 text-muted hover:text-accent"
                      title="Swap exercise for today only"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => removeSessionExercise(activeSession, exIdx)}
                      className="rounded-lg bg-surface-2 p-1 text-muted hover:text-danger"
                      title="Remove for today only"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => addSetToExercise(activeSession, exIdx)}
                      className="inline-flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 text-[11px] font-medium text-muted hover:text-text"
                    >
                      <Plus className="h-3 w-3" /> Set
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {ex.sets.map((st, setIdx) => (
                    <div
                      key={st.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition ${
                        st.completed
                          ? 'border-primary/40 bg-primary/10'
                          : 'border-border bg-surface-2'
                      }`}
                    >
                      <span className="w-5 font-mono text-[11px] text-muted">S{setIdx + 1}</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            updateSet(activeSession, exIdx, setIdx, {
                              weightKg: Math.max(0, Number((st.weightKg - plateStep).toFixed(1)))
                            })
                          }
                          className="rounded-lg border border-border bg-surface px-1.5 py-1 font-mono text-[11px] font-semibold active:scale-90"
                        >
                          −{plateStep}
                        </button>
                        <input
                          type="number"
                          step="0.5"
                          value={st.weightKg}
                          onChange={(e) =>
                            updateSet(activeSession, exIdx, setIdx, {
                              weightKg: Math.max(0, Number(e.target.value) || 0)
                            })
                          }
                          className="w-14 rounded-lg border border-border bg-surface py-1 text-center font-mono text-xs font-semibold tabular-nums outline-none focus:border-primary"
                        />
                        <button
                          onClick={() =>
                            updateSet(activeSession, exIdx, setIdx, {
                              weightKg: Number((st.weightKg + plateStep).toFixed(1))
                            })
                          }
                          className="rounded-lg border border-border bg-surface px-1.5 py-1 font-mono text-[11px] font-semibold active:scale-90"
                        >
                          +{plateStep}
                        </button>
                      </div>
                      <input
                        type="number"
                        value={st.reps}
                        onChange={(e) =>
                          updateSet(activeSession, exIdx, setIdx, {
                            reps: Math.max(1, Number(e.target.value) || 1)
                          })
                        }
                        className="w-11 rounded-lg border border-border bg-surface py-1 text-center font-mono text-xs font-semibold tabular-nums outline-none focus:border-primary"
                        aria-label="Reps"
                      />
                      <button
                        onClick={() =>
                          updateSet(activeSession, exIdx, setIdx, { completed: !st.completed })
                        }
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition active:scale-90 ${
                          st.completed
                            ? 'border-primary bg-primary text-bg'
                            : 'border-border bg-surface text-muted'
                        }`}
                        aria-label="Log set"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <div className="flex gap-2 border-t border-border pt-3">
              <input
                list="exercise-library-datalist"
                value={addTodayExName}
                onChange={(e) => setAddTodayExName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addExerciseForTodayOnly(activeSession);
                }}
                placeholder="Add exercise for today only…"
                className="min-w-0 flex-1 rounded-xl border border-dashed border-border bg-surface-2 px-3 py-2 text-xs outline-none focus:border-primary"
              />
              <datalist id="exercise-library-datalist">
                {(exerciseLibrary ?? []).map((e) => (
                  <option key={e.id} value={e.name} />
                ))}
              </datalist>
              <button
                onClick={() => addExerciseForTodayOnly(activeSession)}
                className="inline-flex items-center gap-1 rounded-xl bg-surface-2 px-3 py-2 text-xs font-semibold hover:bg-border"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smart Split Scheduler */}
      <div className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Smart Split Scheduler</h3>
            <p className="text-[11px] text-muted">
              {settings.splitMode === 'weekday'
                ? 'Weekday mode: follows optional day assignments'
                : 'Rolling rotation: next uncompleted split (locks on Completed Today)'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl bg-surface-2 p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => db.settings.update(1, { splitMode: 'rolling' })}
                className={`rounded-lg px-2.5 py-1 transition ${
                  (settings.splitMode ?? 'rolling') === 'rolling'
                    ? 'bg-primary text-bg'
                    : 'text-muted hover:text-text'
                }`}
              >
                Rolling
              </button>
              <button
                onClick={() => db.settings.update(1, { splitMode: 'weekday' })}
                className={`rounded-lg px-2.5 py-1 transition ${
                  settings.splitMode === 'weekday'
                    ? 'bg-primary text-bg'
                    : 'text-muted hover:text-text'
                }`}
              >
                Weekday
              </button>
            </div>
            <button
              onClick={openNewSplitEditor}
              className="inline-flex items-center gap-1 rounded-xl bg-surface-2 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-border active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" /> New Split
            </button>
          </div>
        </div>

        <div className="mt-3 space-y-2.5">
          {sortedTemplates.map((tpl, idx) => {
            const isTodaySlot = activeSplitInfo.template?.id === tpl.id;
            const isCompletedToday =
              isTodaySlot && activeSplitInfo.reason === 'completed_today';
            const tplMuscles = getTemplateMuscles(tpl);

            return (
              <div
                key={tpl.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 ${
                  isCompletedToday
                    ? 'border-success/50 bg-success/5'
                    : isTodaySlot
                    ? 'border-primary/60 bg-primary/5'
                    : 'border-border bg-surface-2/70'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] text-muted">#{idx + 1}</span>
                    <p className="truncate text-sm font-semibold">{tpl.name}</p>
                    {isCompletedToday ? (
                      <span className="rounded-full bg-success/20 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-success">
                        Completed Today
                      </span>
                    ) : isTodaySlot ? (
                      <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-primary">
                        Today
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {tplMuscles.map((mk) => getMuscleBadge(mk))}
                    <span className="ml-1 text-[11px] text-muted">
                      {tpl.exercises.length} exercises · {tpl.plannedTime}
                      {tpl.assignedWeekdays && tpl.assignedWeekdays.length > 0
                        ? ` · ${tpl.assignedWeekdays.map((d) => d.toUpperCase()).join(', ')}`
                        : ''}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => reorderSplitTemplate(idx, -1)}
                    disabled={idx === 0}
                    className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-text disabled:opacity-30"
                    title="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => reorderSplitTemplate(idx, 1)}
                    disabled={idx === sortedTemplates.length - 1}
                    className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-text disabled:opacity-30"
                    title="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => openEditSplitEditor(tpl)}
                    className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-text"
                    title="Edit split"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {!activeSession && (
                    <button
                      onClick={() => handleStartWorkout(tpl, isCompletedToday)}
                      className="ml-1 inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-bg transition active:scale-95"
                    >
                      <Dumbbell className="h-3.5 w-3.5" /> {isCompletedToday ? 'Again' : 'Start'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Consistency Heatmap */}
      <ConsistencyHeatmap settings={settings} />

      {/* Motivating Hero Gradient Area Charts */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Body Weight Hero Area Chart */}
        <div className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-medium text-muted">Body Weight</span>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums">{bwCurrent} kg</span>
                {bwDelta !== 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      bwDelta > 0
                        ? 'bg-success/15 text-success'
                        : 'bg-warning/15 text-warning'
                    }`}
                  >
                    {bwDelta > 0 ? `+${bwDelta}` : bwDelta} kg
                  </span>
                )}
              </div>
            </div>
            <span className="rounded-xl bg-primary/10 px-2.5 py-1 font-mono text-[10px] text-primary">
              Base 65 kg
            </span>
          </div>
          <div className="mt-3 h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={bwSeries}>
                <defs>
                  <linearGradient id="bwGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" opacity={0.35} />
                <XAxis dataKey="date" tick={{ fill: 'var(--color-muted)', fontSize: 10 }} />
                <YAxis domain={['dataMin - 2', 'dataMax + 2']} tick={{ fill: 'var(--color-muted)', fontSize: 10 }} width={34} />
                <ReferenceLine y={65} stroke="var(--color-muted)" strokeDasharray="4 4" opacity={0.6} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    borderRadius: '14px',
                    fontSize: '12px'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="weight"
                  stroke="var(--color-primary)"
                  strokeWidth={2.5}
                  fill="url(#bwGrad)"
                  dot={{ r: 3.5, fill: 'var(--color-primary)' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Strength Est. 1RM Hero Area Chart */}
        <div className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-medium text-muted">Strength · Est. 1RM</span>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums">
                  {bestPR > 0 ? `${bestPR} kg` : '—'}
                </span>
                {bestPR > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">
                    <Award className="h-3 w-3" /> PR
                  </span>
                )}
              </div>
            </div>
            {allExerciseNames.length > 0 && (
              <select
                value={activeChartExercise}
                onChange={(e) => setSelectedExerciseChart(e.target.value)}
                className="max-w-[140px] rounded-xl border border-border bg-surface-2 px-2 py-1 text-[11px] outline-none"
              >
                {allExerciseNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="mt-3 h-44">
            {strengthSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={strengthSeries}>
                  <defs>
                    <linearGradient id="strGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" opacity={0.35} />
                  <XAxis dataKey="date" tick={{ fill: 'var(--color-muted)', fontSize: 10 }} />
                  <YAxis domain={['dataMin - 5', 'dataMax + 5']} tick={{ fill: 'var(--color-muted)', fontSize: 10 }} width={34} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--color-surface)',
                      borderColor: 'var(--color-border)',
                      borderRadius: '14px',
                      fontSize: '12px'
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="est1RM"
                    stroke="var(--color-accent)"
                    strokeWidth={2.5}
                    fill="url(#strGrad)"
                    dot={{ r: 3.5, fill: 'var(--color-accent)' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-2/40 text-center text-xs text-muted">
                <Award className="mb-1.5 h-5 w-5 text-accent/70" />
                Complete your first workout to unlock your PR curve
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Total Workout Volume (Aggregated strictly by date!) */}
      <div className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[11px] font-medium text-muted">Total Workout Volume</span>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums">
                {lastVol > 0 ? `${lastVol.toLocaleString()} kg` : '—'}
              </span>
              {volDelta !== 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    volDelta > 0
                      ? 'bg-success/15 text-success'
                      : 'bg-warning/15 text-warning'
                  }`}
                >
                  {volDelta > 0 ? `+${volDelta.toLocaleString()}` : volDelta.toLocaleString()} kg
                </span>
              )}
            </div>
          </div>
          <span className="rounded-xl bg-success/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-success">
            {volumeSeries.length} day{volumeSeries.length === 1 ? '' : 's'} aggregated
          </span>
        </div>
        <div className="mt-3 h-44">
          {volumeSeries.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={volumeSeries}>
                <defs>
                  <linearGradient id="volGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-success)" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="var(--color-success)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" opacity={0.35} />
                <XAxis dataKey="date" tick={{ fill: 'var(--color-muted)', fontSize: 10 }} />
                <YAxis tick={{ fill: 'var(--color-muted)', fontSize: 10 }} width={44} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    borderRadius: '14px',
                    fontSize: '12px'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="volume"
                  stroke="var(--color-success)"
                  strokeWidth={2.5}
                  fill="url(#volGrad)"
                  dot={{ r: 3.5, fill: 'var(--color-success)' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-2/40 text-center text-xs text-muted">
              Daily total volume (weight × reps) appears here after you finish a session
            </div>
          )}
        </div>
      </div>

      {/* Add Session / Cardio Modal */}
      <AnimatePresence>
        {addSessionModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
            onClick={() => setAddSessionModalOpen(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border border-border bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Add Cardio / 2nd Session</h3>
                <button onClick={() => setAddSessionModalOpen(false)} className="text-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 space-y-2.5 rounded-2xl border border-success/40 bg-success/5 p-3">
                <p className="text-xs font-semibold text-success">Log Morning Run / Cardio</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <select
                    value={cardioType}
                    onChange={(e) => {
                      const t = e.target.value as CardioSession['type'];
                      setCardioType(t);
                      setCardioLabel(
                        t === 'running'
                          ? 'Morning Run'
                          : t === 'walking'
                          ? 'Brisk Walk'
                          : t === 'cycling'
                          ? 'Cycling'
                          : t === 'hiit'
                          ? 'HIIT Session'
                          : 'Cardio'
                      );
                    }}
                    className="rounded-xl border border-border bg-surface px-2.5 py-2 outline-none"
                  >
                    <option value="running">Running</option>
                    <option value="walking">Walking</option>
                    <option value="cycling">Cycling</option>
                    <option value="hiit">HIIT</option>
                    <option value="other">Other</option>
                  </select>
                  <input
                    type="time"
                    value={cardioTime}
                    onChange={(e) => setCardioTime(e.target.value)}
                    className="rounded-xl border border-border bg-surface px-2.5 py-2 font-mono outline-none"
                  />
                </div>
                <input
                  value={cardioLabel}
                  onChange={(e) => setCardioLabel(e.target.value)}
                  placeholder="Label (e.g., Morning Hostel Run)"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs outline-none"
                />
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <label className="text-muted">
                    Distance (km)
                    <input
                      type="number"
                      step="0.1"
                      value={cardioDistance}
                      onChange={(e) => setCardioDistance(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-surface px-2 py-1.5 font-mono text-text outline-none"
                    />
                  </label>
                  <label className="text-muted">
                    Time (min)
                    <input
                      type="number"
                      value={cardioDuration}
                      onChange={(e) => setCardioDuration(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-surface px-2 py-1.5 font-mono text-text outline-none"
                    />
                  </label>
                  <label className="text-muted">
                    Est. kcal
                    <input
                      type="number"
                      value={cardioBurn}
                      onChange={(e) => setCardioBurn(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-surface px-2 py-1.5 font-mono text-text outline-none"
                    />
                  </label>
                </div>
                <button
                  onClick={handleSaveCardio}
                  className="w-full rounded-xl bg-success py-2 text-xs font-semibold text-bg active:scale-95"
                >
                  Save Cardio Session
                </button>
              </div>

              <div className="mt-4">
                <p className="text-xs font-semibold text-muted">Or Start a 2nd Gym Split Today</p>
                <div className="mt-2 space-y-1.5">
                  {sortedTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      onClick={() => handleStartWorkout(tpl, true)}
                      className="flex w-full items-center justify-between rounded-xl border border-border bg-surface-2 px-3 py-2 text-left text-xs hover:border-primary"
                    >
                      <span className="font-semibold">{tpl.name}</span>
                      <span className="text-primary">Start →</span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Split Template Create / Edit Modal */}
      <AnimatePresence>
        {editorOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
            onClick={() => setEditorOpen(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border border-border bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  {editingTplId !== null ? 'Edit Split Day' : 'Create Split Day'}
                </h3>
                <button onClick={() => setEditorOpen(false)} className="text-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="e.g., Chest + Triceps"
                    className="col-span-2 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs outline-none focus:border-primary"
                  />
                  <input
                    type="time"
                    value={tplTime}
                    onChange={(e) => setTplTime(e.target.value)}
                    className="rounded-xl border border-border bg-surface-2 px-2 py-2 font-mono text-xs outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <span className="text-[11px] text-muted">Optional Weekday Assignment</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((w) => {
                      const active = tplWeekdays.includes(w.key);
                      return (
                        <button
                          key={w.key}
                          onClick={() => toggleEditorWeekday(w.key)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                            active
                              ? 'bg-primary text-bg'
                              : 'border border-border bg-surface-2 text-muted'
                          }`}
                        >
                          {w.short}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] text-muted">Ordered Exercise List</span>
                  <div className="mt-1.5 space-y-1.5">
                    {tplExercises.map((ex, i) => (
                      <div
                        key={ex.id}
                        className="flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-2.5 py-1.5"
                      >
                        <span className="w-4 font-mono text-[10px] text-muted">{i + 1}</span>
                        <span className="min-w-0 flex-1 truncate font-medium">{ex.name}</span>
                        {getMuscleBadge(ex.primaryMuscle)}
                        <button
                          onClick={() => moveEditorExercise(i, -1)}
                          disabled={i === 0}
                          className="p-1 text-muted hover:text-text disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => moveEditorExercise(i, 1)}
                          disabled={i === tplExercises.length - 1}
                          className="p-1 text-muted hover:text-text disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() =>
                            setTplExercises((prev) => prev.filter((_, idx) => idx !== i))
                          }
                          className="p-1 text-muted hover:text-danger"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <input
                      list="exercise-library-datalist"
                      value={newTplExName}
                      onChange={(e) => setNewTplExName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') addExerciseToEditor();
                      }}
                      placeholder="Pick or type exercise…"
                      className="min-w-0 flex-1 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs outline-none focus:border-primary"
                    />
                    <select
                      value={newTplExMuscle}
                      onChange={(e) => setNewTplExMuscle(e.target.value)}
                      className="rounded-xl border border-border bg-surface-2 px-2 py-2 text-xs outline-none"
                    >
                      {(muscleGroups ?? []).map((mg) => (
                        <option key={mg.key} value={mg.key}>
                          {mg.name}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => addExerciseToEditor()}
                      className="rounded-xl bg-surface-2 px-3 py-2 text-xs font-semibold hover:bg-border"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  {editingTplId !== null && (
                    <button
                      onClick={async () => {
                        const target = sortedTemplates.find((t) => t.id === editingTplId);
                        if (target) await deleteSplitTemplate(target);
                        setEditorOpen(false);
                      }}
                      className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-semibold text-danger"
                    >
                      Delete
                    </button>
                  )}
                  <button
                    onClick={saveSplitTemplate}
                    className="flex-1 rounded-xl bg-primary py-2.5 text-xs font-semibold text-bg active:scale-95"
                  >
                    Save Split
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Swap Exercise (Today Only) Modal — integrated with All Exercises Library */}
      <AnimatePresence>
        {swapExIdx !== null && activeSession && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
            onClick={() => setSwapExIdx(null)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[80vh] w-full max-w-sm overflow-y-auto rounded-3xl border border-border bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">Swap Exercise (Today Only)</h3>
                  <p className="text-xs text-muted">
                    {activeSession.exercises[swapExIdx]?.name} → replacement
                  </p>
                </div>
                <button onClick={() => setSwapExIdx(null)} className="text-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                value={swapExName}
                onChange={(e) => setSwapExName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') confirmSwapExerciseForTodayOnly(activeSession);
                }}
                placeholder="Search or type replacement…"
                className="mt-3 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary"
              />
              <button
                onClick={() => confirmSwapExerciseForTodayOnly(activeSession)}
                className="mt-2.5 w-full rounded-xl bg-primary py-2 text-xs font-semibold text-bg active:scale-95"
              >
                Swap for Today
              </button>
              <div className="mt-3 max-h-48 space-y-1 overflow-y-auto">
                {(exerciseLibrary ?? [])
                  .filter(
                    (e) =>
                      !swapExName.trim() ||
                      e.name.toLowerCase().includes(swapExName.toLowerCase())
                  )
                  .slice(0, 15)
                  .map((e) => (
                    <button
                      key={e.id}
                      onClick={() => confirmSwapExerciseForTodayOnly(activeSession, e.name)}
                      className="flex w-full items-center justify-between rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-left text-xs hover:border-primary"
                    >
                      <span className="truncate">{e.name}</span>
                      {getMuscleBadge(e.primaryMuscle)}
                    </button>
                  ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Shift Timing Modal */}
      <AnimatePresence>
        {shiftModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
            onClick={() => setShiftModalOpen(false)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-border bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">One-Tap Reschedule</h3>
                <button onClick={() => setShiftModalOpen(false)} className="text-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-muted">
                Missed the morning window? Shift cleanly without marking the session abandoned.
              </p>
              <div className="mt-3 space-y-2">
                <button
                  onClick={() => shiftTiming('evening')}
                  className="flex w-full items-center justify-between rounded-xl border border-border bg-surface-2 px-3.5 py-3 text-sm font-medium hover:border-primary"
                >
                  <span>Move to Evening</span>
                  <span className="font-mono text-xs text-primary">Today · 18:00</span>
                </button>
                <button
                  onClick={() => shiftTiming('tomorrow')}
                  className="flex w-full items-center justify-between rounded-xl border border-border bg-surface-2 px-3.5 py-3 text-sm font-medium hover:border-accent"
                >
                  <span>Move to Tomorrow</span>
                  <span className="font-mono text-xs text-accent">
                    {addDaysISO(todayISO, 1)} · {settings.defaultGymPlannedTime}
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
