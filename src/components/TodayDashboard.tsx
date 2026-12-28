import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Calendar,
  Dumbbell,
  Footprints,
  Moon,
  Plus,
  RefreshCw,
  ArrowLeftRight,
  Star,
  CalendarOff,
  X,
  Check,
  Sparkles,
  Leaf
} from 'lucide-react';
import { db, DEFAULT_SETTINGS } from '../db';
import type {
  AppSettings,
  MealDishLog,
  MealSlot,
  MessDishItem,
  MicronutrientValues,
  QuickFood
} from '../types';
import {
  addDaysISO,
  formatDateISO,
  formatDisplayDate,
  getActiveOrNextMealSlot,
  getMealWindowState,
  getWeekdayKey,
  isDateInRange
} from '../lib/dates';
import { cancelMealNotificationsForDate } from '../lib/notifications';
import {
  calculateStepBurnKcal,
  isHealthConnectPlatform,
  syncTodayActivityFromHealthConnect
} from '../lib/healthConnect';
import {
  getActiveSplitForDate,
  sortSplitTemplates,
  startWorkoutSessionFromTemplate
} from '../lib/splits';
import { DateCalendarModal } from './DateCalendarModal';

interface TodayDashboardProps {
  settings: AppSettings;
  focusMealSlot?: MealSlot | null;
  onClearFocusMeal?: () => void;
  onOpenMenuImporter: () => void;
  onOpenGym: () => void;
}

const MICRO_TARGETS: {
  key: keyof MicronutrientValues;
  label: string;
  unit: string;
  target: number;
  isIndicator?: boolean;
}[] = [
  { key: 'calciumMg', label: 'Calcium', unit: 'mg', target: 1000 },
  { key: 'ironMg', label: 'Iron', unit: 'mg', target: 14 },
  { key: 'vitaminDIU', label: 'Vitamin D', unit: 'IU', target: 600 },
  { key: 'vitaminB12Mcg', label: 'Vitamin B12', unit: 'mcg', target: 2.4 },
  { key: 'magnesiumMg', label: 'Magnesium', unit: 'mg', target: 400 },
  { key: 'zincMg', label: 'Zinc', unit: 'mg', target: 11 },
  { key: 'fibreG', label: 'Fibre', unit: 'g', target: 30, isIndicator: true }
];

function scaleMicros(
  m: MicronutrientValues | undefined,
  servings: number
): MicronutrientValues | undefined {
  if (!m) return undefined;
  return {
    calciumMg: m.calciumMg ? Math.round(m.calciumMg * servings * 10) / 10 : 0,
    ironMg: m.ironMg ? Math.round(m.ironMg * servings * 10) / 10 : 0,
    vitaminDIU: m.vitaminDIU ? Math.round(m.vitaminDIU * servings) : 0,
    vitaminB12Mcg: m.vitaminB12Mcg ? Math.round(m.vitaminB12Mcg * servings * 10) / 10 : 0,
    magnesiumMg: m.magnesiumMg ? Math.round(m.magnesiumMg * servings * 10) / 10 : 0,
    zincMg: m.zincMg ? Math.round(m.zincMg * servings * 10) / 10 : 0,
    fibreG: m.fibreG ? Math.round(m.fibreG * servings * 10) / 10 : 0
  };
}

export function TodayDashboard({
  settings,
  focusMealSlot,
  onClearFocusMeal,
  onOpenMenuImporter,
  onOpenGym
}: TodayDashboardProps) {
  const [selectedDate, setSelectedDate] = useState<string>(() => formatDateISO());
  const todayISO = formatDateISO();
  const isToday = selectedDate === todayISO;
  const weekday = getWeekdayKey(selectedDate);
  const dayOfMonth = Number(selectedDate.slice(8, 10));

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [microsExpanded, setMicrosExpanded] = useState(false);
  const [expandedSkipped, setExpandedSkipped] = useState<Record<MealSlot, boolean>>({
    breakfast: false,
    lunch: false,
    dinner: false,
    extra: true
  });
  const [activeSlot, setActiveSlot] = useState<MealSlot>(() =>
    getActiveOrNextMealSlot(settings.mealWindows)
  );
  const [editingServingLog, setEditingServingLog] = useState<MealDishLog | null>(null);
  const [subTarget, setSubTarget] = useState<{ slot: MealSlot; dish: MessDishItem } | null>(null);
  const [subName, setSubName] = useState('');
  const [subKcal, setSubKcal] = useState('200');
  const [subProtein, setSubProtein] = useState('16');
  const [quickAddSlot, setQuickAddSlot] = useState<MealSlot | null>(null);
  const [customQuickName, setCustomQuickName] = useState('');
  const [customQuickKcal, setCustomQuickKcal] = useState('180');
  const [customQuickProtein, setCustomQuickProtein] = useState('10');
  const [syncingSteps, setSyncingSteps] = useState(false);
  const [switchSplitOpen, setSwitchSplitOpen] = useState(false);

  const menuEntries = useLiveQuery(
    () => db.messMenu.where('weekday').equals(weekday).toArray(),
    [weekday]
  );
  const monthlyEntries = useLiveQuery(
    () => db.monthlyMessMenu.where('dayOfMonth').equals(dayOfMonth).toArray(),
    [dayOfMonth]
  );
  const dayLogs = useLiveQuery(
    () => db.mealDishLogs.where('date').equals(selectedDate).toArray(),
    [selectedDate]
  );
  const substitutions = useLiveQuery(
    () => db.substitutions.where('date').equals(selectedDate).toArray(),
    [selectedDate]
  );
  const holidayRanges = useLiveQuery(() => db.holidayRanges.toArray(), []);
  const quickFoods = useLiveQuery(() => db.quickFoods.toArray(), []);
  const activity = useLiveQuery(
    () => db.dailyActivity.where('date').equals(selectedDate).first(),
    [selectedDate]
  );
  const sessions = useLiveQuery(
    () => db.workoutSessions.where('date').equals(selectedDate).toArray(),
    [selectedDate]
  );
  const cardioToday = useLiveQuery(
    () => db.cardioSessions.where('date').equals(selectedDate).toArray(),
    [selectedDate]
  );
  const allSessions = useLiveQuery(() => db.workoutSessions.toArray(), []);
  const workoutTemplates = useLiveQuery(() => db.workoutTemplates.toArray(), []);

  const sortedTemplates = useMemo(
    () => sortSplitTemplates(workoutTemplates ?? []),
    [workoutTemplates]
  );

  const activeSplitInfo = useMemo(
    () => getActiveSplitForDate(sortedTemplates, allSessions ?? [], settings, selectedDate),
    [sortedTemplates, allSessions, settings, selectedDate]
  );

  const inProgressSession = useMemo(
    () => (allSessions ?? []).find((s) => s.status === 'in_progress'),
    [allSessions]
  );

  const todayCompletedSession = useMemo(
    () => (sessions ?? []).find((s) => s.status === 'completed'),
    [sessions]
  );

  useEffect(() => {
    if (focusMealSlot) {
      setSelectedDate(todayISO);
      setActiveSlot(focusMealSlot);
      setExpandedSkipped((prev) => ({ ...prev, [focusMealSlot]: true }));
      const el = document.getElementById(`meal-${focusMealSlot}`);
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
      }
      onClearFocusMeal?.();
    }
  }, [focusMealSlot, todayISO, onClearFocusMeal]);

  useEffect(() => {
    if (isToday && !focusMealSlot) {
      setActiveSlot(getActiveOrNextMealSlot(settings.mealWindows));
    }
  }, [isToday, settings.mealWindows, focusMealSlot]);

  const activeHoliday = useMemo(() => {
    return (holidayRanges ?? []).find((h) => isDateInRange(selectedDate, h.startDate, h.endDate));
  }, [holidayRanges, selectedDate]);

  const totals = useMemo(() => {
    const logs = dayLogs ?? [];
    const micros: Required<MicronutrientValues> = {
      calciumMg: 0,
      ironMg: 0,
      vitaminDIU: 0,
      vitaminB12Mcg: 0,
      magnesiumMg: 0,
      zincMg: 0,
      fibreG: 0
    };
    const macro = logs.reduce(
      (acc, l) => {
        if (l.micros) {
          micros.calciumMg += l.micros.calciumMg ?? 0;
          micros.ironMg += l.micros.ironMg ?? 0;
          micros.vitaminDIU += l.micros.vitaminDIU ?? 0;
          micros.vitaminB12Mcg += l.micros.vitaminB12Mcg ?? 0;
          micros.magnesiumMg += l.micros.magnesiumMg ?? 0;
          micros.zincMg += l.micros.zincMg ?? 0;
          micros.fibreG += l.micros.fibreG ?? 0;
        }
        return {
          kcal: acc.kcal + l.kcal,
          protein: acc.protein + l.protein,
          carbs: acc.carbs + l.carbs,
          fat: acc.fat + l.fat
        };
      },
      { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    );
    return { ...macro, micros };
  }, [dayLogs]);

  const steps = activity?.steps ?? 0;
  const stepBurnKcal = calculateStepBurnKcal(steps, settings.kcalPerStep || DEFAULT_SETTINGS.kcalPerStep);
  const gymBurnKcal = (sessions ?? []).reduce(
    (sum, s) => sum + (s.status === 'completed' ? s.estimatedBurnKcal : 0),
    0
  );
  const cardioBurnKcal = (cardioToday ?? []).reduce((sum, c) => sum + c.estimatedBurnKcal, 0);
  const totalBurned = stepBurnKcal + gymBurnKcal + cardioBurnKcal;
  const netKcal = Math.round(totals.kcal - totalBurned);
  const proteinPct = Math.min(100, Math.round((totals.protein / Math.max(1, settings.dailyProteinTarget)) * 100));
  const kcalPct = Math.min(100, Math.round((totals.kcal / Math.max(1, settings.dailyKcalTarget)) * 100));

  async function handleRefreshSteps() {
    setSyncingSteps(true);
    try {
      await syncTodayActivityFromHealthConnect(selectedDate);
    } finally {
      setTimeout(() => setSyncingSteps(false), 300);
    }
  }

  function getResolvedDishesForSlot(slot: MealSlot): { dish: MessDishItem; substitutedFrom?: string }[] {
    if (slot === 'extra') return [];
    // Prefer monthly mess calendar entry if mode is monthly and entry exists
    const monthlyMatch =
      settings.messMenuMode === 'monthly'
        ? (monthlyEntries ?? []).find((m) => m.slot === slot && m.dishes.length > 0)
        : undefined;
    const weeklyMatch = (menuEntries ?? []).find((m) => m.slot === slot);
    const baseDishes = monthlyMatch?.dishes ?? weeklyMatch?.dishes ?? [];
    const slotSubs = (substitutions ?? []).filter((s) => s.slot === slot);
    return baseDishes.map((d) => {
      const sub = slotSubs.find((s) => s.originalDishId === d.id);
      if (sub) {
        return { dish: sub.replacement, substitutedFrom: d.name };
      }
      return { dish: d };
    });
  }

  function getLogForDish(slot: MealSlot, dishId: string): MealDishLog | undefined {
    return (dayLogs ?? []).find((l) => l.slot === slot && l.dishId === dishId);
  }

  async function logOrUpdateDish(
    slot: MealSlot,
    dish: MessDishItem,
    nextServings: number,
    source: 'mess' | 'substitution' | 'quick'
  ) {
    const existing = getLogForDish(slot, dish.id);
    if (nextServings <= 0) {
      if (existing?.id) {
        await db.mealDishLogs.delete(existing.id);
      }
      return;
    }

    const kcalPer = existing?.kcalPerServing ?? dish.macrosPerServing.kcal;
    const proteinPer = existing?.proteinPerServing ?? dish.macrosPerServing.protein;
    const carbsPer = existing?.carbsPerServing ?? dish.macrosPerServing.carbs;
    const fatPer = existing?.fatPerServing ?? dish.macrosPerServing.fat;

    const payload: MealDishLog = {
      date: selectedDate,
      slot,
      dishId: dish.id,
      name: dish.name,
      servings: Number(nextServings.toFixed(2)),
      unit: dish.unit,
      kcalPerServing: kcalPer,
      proteinPerServing: proteinPer,
      carbsPerServing: carbsPer,
      fatPerServing: fatPer,
      kcal: Math.round(kcalPer * nextServings),
      protein: Math.round(proteinPer * nextServings * 10) / 10,
      carbs: Math.round(carbsPer * nextServings * 10) / 10,
      fat: Math.round(fatPer * nextServings * 10) / 10,
      micros: scaleMicros(dish.macrosPerServing.micros, nextServings),
      source,
      loggedAt: existing?.loggedAt ?? Date.now()
    };

    if (existing?.id) {
      await db.mealDishLogs.update(existing.id, payload);
    } else {
      await db.mealDishLogs.add(payload);
    }

    if (isToday && slot !== 'extra') {
      cancelMealNotificationsForDate(selectedDate, slot);
    }
  }

  async function handleSaveSubstitution() {
    if (!subTarget || !subName.trim()) return;
    const replacement: MessDishItem = {
      id: `sub-${subTarget.dish.id}-${Date.now()}`,
      name: subName.trim(),
      defaultServing: 1,
      unit: subTarget.dish.unit || 'bowl',
      macrosPerServing: {
        kcal: Math.max(0, Number(subKcal) || 0),
        protein: Math.max(0, Number(subProtein) || 0),
        carbs: 10,
        fat: 6
      }
    };

    const existing = (substitutions ?? []).find(
      (s) => s.slot === subTarget.slot && s.originalDishId === subTarget.dish.id
    );
    if (existing?.id) {
      await db.substitutions.update(existing.id, { replacement, createdAt: Date.now() });
    } else {
      await db.substitutions.add({
        date: selectedDate,
        slot: subTarget.slot,
        originalDishId: subTarget.dish.id,
        replacement,
        createdAt: Date.now()
      });
    }

    const oldLog = getLogForDish(subTarget.slot, subTarget.dish.id);
    if (oldLog?.id) {
      await db.mealDishLogs.delete(oldLog.id);
    }

    setSubTarget(null);
    setSubName('');
  }

  async function handleQuickAddFood(slot: MealSlot, food: QuickFood) {
    const existing = getLogForDish(slot, `quick-${food.id}`);
    const nextServings = existing ? existing.servings + food.defaultServing : food.defaultServing;
    await logOrUpdateDish(
      slot,
      {
        id: `quick-${food.id}`,
        name: food.name,
        defaultServing: food.defaultServing,
        unit: food.unit,
        macrosPerServing: food.macrosPerServing
      },
      nextServings,
      'quick'
    );
    setQuickAddSlot(null);
  }

  async function handleCustomQuickAdd(slot: MealSlot, saveToFavorites: boolean) {
    if (!customQuickName.trim()) return;
    const kcal = Math.max(0, Number(customQuickKcal) || 0);
    const protein = Math.max(0, Number(customQuickProtein) || 0);
    const id = `custom-${Date.now()}`;
    await logOrUpdateDish(
      slot,
      {
        id,
        name: customQuickName.trim(),
        defaultServing: 1,
        unit: 'serving',
        macrosPerServing: { kcal, protein, carbs: 0, fat: 0 }
      },
      1,
      'quick'
    );
    if (saveToFavorites) {
      await db.quickFoods.add({
        name: customQuickName.trim(),
        defaultServing: 1,
        unit: 'serving',
        macrosPerServing: { kcal, protein, carbs: 0, fat: 0 },
        favorite: true,
        category: 'canteen',
        createdAt: Date.now()
      });
    }
    setCustomQuickName('');
    setQuickAddSlot(null);
  }

  const sortedQuickFoods = useMemo(() => {
    return [...(quickFoods ?? [])].sort((a, b) => Number(b.favorite) - Number(a.favorite));
  }, [quickFoods]);

  const scheduledMealWindows = settings.mealWindows.filter((w) => w.slot !== 'extra');
  const extraLogs = (dayLogs ?? []).filter((l) => l.slot === 'extra');
  const extraKcal = Math.round(extraLogs.reduce((s, l) => s + l.kcal, 0));
  const extraProtein = Math.round(extraLogs.reduce((s, l) => s + l.protein, 0));

  return (
    <div className="space-y-4 pb-6">
      {/* Date Strip with Clickable Calendar Picker */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-surface/80 p-1.5 backdrop-blur-sm">
        <button
          onClick={() => setSelectedDate(addDaysISO(selectedDate, -1))}
          className="rounded-xl p-2 text-muted transition hover:bg-surface-2 hover:text-text active:scale-95"
          aria-label="Previous day"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <button
          onClick={() => setCalendarOpen(true)}
          className="flex items-center gap-2 rounded-xl px-3.5 py-1.5 transition hover:bg-surface-2 active:scale-95"
        >
          <Calendar className="h-4 w-4 text-primary" />
          <div className="flex flex-col items-start text-left">
            <span className="text-sm font-semibold leading-tight tracking-tight">
              {isToday ? 'Today' : formatDisplayDate(selectedDate)}
            </span>
            <span className="text-[11px] leading-tight text-muted">
              {isToday ? formatDisplayDate(selectedDate) : selectedDate} · tap to pick date
            </span>
          </div>
        </button>

        <button
          onClick={() => setSelectedDate(addDaysISO(selectedDate, 1))}
          className="rounded-xl p-2 text-muted transition hover:bg-surface-2 hover:text-text active:scale-95"
          aria-label="Next day"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Hero Macro Summary Card Box with subtle offline-safe gradient SVG accent */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-surface p-5 shadow-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-primary/15 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-accent/15 blur-2xl"
        />

        <div className="relative grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-border/70 bg-surface-2/60 p-3.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-muted">Protein</span>
              <span className="font-mono text-xs font-semibold text-primary tabular-nums">{proteinPct}%</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold tabular-nums">{Math.round(totals.protein)}</span>
              <span className="text-xs text-muted tabular-nums">/ {settings.dailyProteinTarget}g</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface">
              <motion.div
                className="h-full rounded-full bg-primary"
                initial={false}
                animate={{ width: `${proteinPct}%` }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-border/70 bg-surface-2/60 p-3.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-muted">Calories</span>
              <span className="font-mono text-xs font-semibold text-accent tabular-nums">{kcalPct}%</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold tabular-nums">{Math.round(totals.kcal)}</span>
              <span className="text-xs text-muted tabular-nums">/ {settings.dailyKcalTarget}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface">
              <motion.div
                className="h-full rounded-full bg-accent"
                initial={false}
                animate={{ width: `${kcalPct}%` }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              />
            </div>
          </div>
        </div>

        {/* Carbs & Fats compact pills */}
        <div className="relative mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-xl border border-border/60 bg-surface-2/50 py-2">
            <span className="block text-[10px] text-muted">Carbs</span>
            <span className="font-mono font-semibold tabular-nums">{Math.round(totals.carbs)}g</span>
          </div>
          <div className="rounded-xl border border-border/60 bg-surface-2/50 py-2">
            <span className="block text-[10px] text-muted">Fats</span>
            <span className="font-mono font-semibold tabular-nums">{Math.round(totals.fat)}g</span>
          </div>
          <div className="rounded-xl border border-border/60 bg-surface-2/50 py-2">
            <span className="block text-[10px] text-muted">Net kcal</span>
            <span className="font-mono font-semibold tabular-nums">{netKcal}</span>
          </div>
        </div>

        {/* Activity Strip */}
        <div className="relative mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
          {isHealthConnectPlatform() || activity?.source === 'health_connect' ? (
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                <Footprints className="h-3.5 w-3.5 text-primary" />
                {steps.toLocaleString()} steps
              </span>
              {activity?.sleepMinutes ? (
                <span className="inline-flex items-center gap-1 text-muted tabular-nums">
                  <Moon className="h-3.5 w-3.5 text-accent" />
                  {(activity.sleepMinutes / 60).toFixed(1)}h
                </span>
              ) : null}
              <span className="text-muted tabular-nums">−{totalBurned} burn</span>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-muted">
              <Footprints className="h-3 w-3 text-primary" />
              Health Connect sync ready for Android APK
            </span>
          )}
          {(gymBurnKcal + cardioBurnKcal) > 0 && (
            <span className="rounded-full bg-success/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-success tabular-nums">
              −{gymBurnKcal + cardioBurnKcal} workout kcal
            </span>
          )}
          {isHealthConnectPlatform() && (
            <button
              onClick={handleRefreshSteps}
              className="inline-flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 text-[11px] font-medium text-muted hover:text-text"
            >
              <RefreshCw className={`h-3 w-3 ${syncingSteps ? 'animate-spin' : ''}`} />
              Sync
            </button>
          )}
        </div>
      </div>

      {/* Collapsible V1 Micronutrients & Fibre Card Box (Strictly 6 micros + Fibre) */}
      <div className="rounded-2xl border border-border bg-surface shadow-sm">
        <button
          onClick={() => setMicrosExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-success/15 text-success">
              <Leaf className="h-3.5 w-3.5" />
            </span>
            <div>
              <span className="text-sm font-semibold">Micronutrients & Fibre</span>
              <span className="ml-2 text-[11px] text-muted tabular-nums">
                Fibre {Math.round(totals.micros.fibreG)}/30g
              </span>
            </div>
          </div>
          {microsExpanded ? (
            <ChevronUp className="h-4 w-4 text-muted" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted" />
          )}
        </button>

        <AnimatePresence>
          {microsExpanded && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-2 gap-2.5 border-t border-border/70 p-4 sm:grid-cols-4">
                {MICRO_TARGETS.map((m) => {
                  const val = Math.round((totals.micros[m.key] ?? 0) * 10) / 10;
                  const pct = Math.min(100, Math.round((val / m.target) * 100));
                  return (
                    <div
                      key={m.key}
                      className="rounded-xl border border-border/70 bg-surface-2/60 p-2.5"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-muted">{m.label}</span>
                        <span className="font-mono text-[10px] text-primary tabular-nums">{pct}%</span>
                      </div>
                      <p className="mt-1 font-mono text-xs font-bold tabular-nums">
                        {val}{' '}
                        <span className="font-normal text-muted">
                          / {m.target} {m.unit}
                        </span>
                      </p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface">
                        <div
                          className={`h-full rounded-full ${
                            m.isIndicator ? 'bg-success' : 'bg-primary'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Today's Active Split Card Box */}
      {activeSplitInfo.template && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/35 bg-gradient-to-r from-surface to-surface-2 p-4 shadow-sm">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Dumbbell className="h-3.5 w-3.5 text-primary" />
              <span
                className={`text-[10px] font-semibold uppercase tracking-wide ${
                  todayCompletedSession && activeSplitInfo.reason === 'completed_today'
                    ? 'text-success'
                    : 'text-primary'
                }`}
              >
                {inProgressSession
                  ? 'Workout In Progress'
                  : activeSplitInfo.reason === 'completed_today'
                  ? 'Completed Today'
                  : activeSplitInfo.reason === 'weekday'
                  ? 'Weekday Split'
                  : activeSplitInfo.reason === 'override'
                  ? 'Switched Today'
                  : 'Rolling Rotation'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-sm font-semibold">
              Today: {activeSplitInfo.template.name}{' '}
              <span className="font-normal text-muted">
                — {activeSplitInfo.template.exercises.length} exercises
              </span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => setSwitchSplitOpen(true)}
              className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text transition hover:border-primary active:scale-95"
            >
              Switch Split
            </button>
            <button
              onClick={async () => {
                if (
                  !inProgressSession &&
                  activeSplitInfo.reason !== 'completed_today' &&
                  activeSplitInfo.template
                ) {
                  await startWorkoutSessionFromTemplate(
                    activeSplitInfo.template,
                    selectedDate,
                    allSessions ?? []
                  );
                }
                onOpenGym();
              }}
              className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-bg transition active:scale-95"
            >
              {inProgressSession
                ? 'Resume'
                : activeSplitInfo.reason === 'completed_today'
                ? 'View Gym'
                : 'Start Workout'}
            </button>
          </div>
        </div>
      )}

      {/* Holiday / Home Mode Banner */}
      {activeHoliday && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-xs">
          <CalendarOff className="h-4 w-4 shrink-0 text-warning" />
          <div>
            <span className="font-semibold text-warning">{activeHoliday.label}</span>
            <span className="text-muted">
              {' '}— Mess meals paused ({activeHoliday.startDate} to {activeHoliday.endDate}). You can still log anything in Extra.
            </span>
          </div>
        </div>
      )}

      {/* Scheduled Hostel Mess Meal Cards (Breakfast, Lunch, Dinner) */}
      <div className="space-y-3">
        {scheduledMealWindows.map((win) => {
          const resolved = getResolvedDishesForSlot(win.slot);
          const slotLogs = (dayLogs ?? []).filter((l) => l.slot === win.slot);
          const quickLogs = slotLogs.filter((l) => l.source === 'quick');
          const slotKcal = Math.round(slotLogs.reduce((s, l) => s + l.kcal, 0));
          const slotProtein = Math.round(slotLogs.reduce((s, l) => s + l.protein, 0));
          const winState = isToday ? getMealWindowState(win) : 'passed';
          const isPassedEmpty =
            !activeHoliday &&
            isToday &&
            winState === 'passed' &&
            slotLogs.length === 0 &&
            !expandedSkipped[win.slot];
          const isFocused = isToday && activeSlot === win.slot && !isPassedEmpty;

          if (isPassedEmpty) {
            return (
              <div
                key={win.slot}
                id={`meal-${win.slot}`}
                className="flex items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5 shadow-sm"
              >
                <div>
                  <span className="text-sm font-medium text-muted">{win.label} — Not logged</span>
                  <span className="ml-2 font-mono text-[11px] text-muted/70">{win.end}</span>
                </div>
                <button
                  onClick={() =>
                    setExpandedSkipped((prev) => ({ ...prev, [win.slot]: true }))
                  }
                  className="rounded-xl bg-primary/15 px-3 py-1.5 text-xs font-semibold text-primary transition active:scale-95"
                >
                  Log Now
                </button>
              </div>
            );
          }

          return (
            <section
              key={win.slot}
              id={`meal-${win.slot}`}
              className={`overflow-hidden rounded-2xl border bg-surface shadow-sm transition ${
                isFocused ? 'border-primary/60' : 'border-border'
              }`}
            >
              <div className="flex items-center justify-between border-b border-border/70 bg-surface-2/40 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{win.label}</span>
                  <span className="font-mono text-[11px] text-muted tabular-nums">
                    {win.start}–{win.end}
                  </span>
                  {winState === 'active' && isToday && (
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                      Now
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {slotLogs.length > 0 && (
                    <span className="font-mono text-[11px] text-muted tabular-nums">
                      {slotKcal} kcal · <span className="text-primary">{slotProtein}g P</span>
                    </span>
                  )}
                  <button
                    onClick={() => setQuickAddSlot(win.slot)}
                    className="inline-flex items-center gap-1 rounded-xl bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-text transition hover:bg-border active:scale-95"
                  >
                    <Plus className="h-3 w-3" /> Add
                  </button>
                </div>
              </div>

              <div className="divide-y divide-border/50">
                {resolved.length === 0 && quickLogs.length === 0 ? (
                  <div className="flex items-center justify-between px-4 py-3.5 text-xs text-muted">
                    <span>
                      No dishes scheduled for{' '}
                      {settings.messMenuMode === 'monthly' ? `Day ${dayOfMonth}` : weekday.toUpperCase()}.
                    </span>
                    <button
                      onClick={onOpenMenuImporter}
                      className="font-semibold text-primary hover:underline"
                    >
                      Import Menu
                    </button>
                  </div>
                ) : null}

                {resolved.map(({ dish, substitutedFrom }) => {
                  const log = getLogForDish(win.slot, dish.id);
                  const qty = log?.servings ?? 0;
                  const isLogged = qty > 0;

                  return (
                    <div
                      key={dish.id}
                      className={`flex items-center justify-between px-4 py-2.5 transition ${
                        isLogged ? 'bg-primary/5' : ''
                      }`}
                    >
                      <button
                        onClick={() => {
                          if (!isLogged) {
                            logOrUpdateDish(
                              win.slot,
                              dish,
                              dish.defaultServing,
                              substitutedFrom ? 'substitution' : 'mess'
                            );
                          } else if (log) {
                            setEditingServingLog(log);
                          }
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left active:opacity-80"
                      >
                        <span className={`truncate text-sm font-medium ${isLogged ? 'text-text' : 'text-text/85'}`}>
                          {dish.name}
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-xs tabular-nums ${
                            isLogged
                              ? 'bg-primary/20 font-semibold text-primary'
                              : 'border border-dashed border-border text-muted'
                          }`}
                        >
                          {isLogged ? `(${qty})` : '( )'}
                        </span>
                        {substitutedFrom && (
                          <span className="hidden truncate text-[10px] text-accent sm:inline">
                            was {substitutedFrom}
                          </span>
                        )}
                      </button>

                      <div className="ml-2 flex shrink-0 items-center gap-1">
                        {isLogged ? (
                          <>
                            <button
                              onClick={() =>
                                logOrUpdateDish(
                                  win.slot,
                                  dish,
                                  qty <= 0.5 ? 0 : qty <= 1 ? qty - 0.5 : qty - 1,
                                  substitutedFrom ? 'substitution' : 'mess'
                                )
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-2 text-sm font-semibold transition active:scale-90"
                              aria-label={`Decrease ${dish.name}`}
                            >
                              −
                            </button>
                            <button
                              onClick={() =>
                                logOrUpdateDish(
                                  win.slot,
                                  dish,
                                  qty + (qty < 1 ? 0.5 : 1),
                                  substitutedFrom ? 'substitution' : 'mess'
                                )
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-2 text-sm font-semibold transition active:scale-90"
                              aria-label={`Increase ${dish.name}`}
                            >
                              +
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => {
                              setSubTarget({ slot: win.slot, dish });
                              setSubName('');
                              setSubKcal(String(dish.macrosPerServing.kcal));
                              setSubProtein(String(dish.macrosPerServing.protein));
                            }}
                            className="rounded-lg p-1.5 text-muted/70 transition hover:bg-surface-2 hover:text-accent"
                            title="Substitute for today only"
                            aria-label={`Substitute ${dish.name}`}
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {quickLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between bg-accent/5 px-4 py-2.5"
                  >
                    <button
                      onClick={() => setEditingServingLog(log)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="truncate text-sm font-medium">{log.name}</span>
                      <span className="shrink-0 rounded-md bg-accent/20 px-1.5 py-0.5 font-mono text-xs font-semibold text-accent tabular-nums">
                        ({log.servings})
                      </span>
                      <span className="text-[10px] text-muted tabular-nums">
                        {Math.round(log.protein)}g P
                      </span>
                    </button>
                    <div className="ml-2 flex items-center gap-1">
                      <button
                        onClick={() =>
                          logOrUpdateDish(
                            win.slot,
                            {
                              id: log.dishId,
                              name: log.name,
                              defaultServing: 1,
                              unit: log.unit,
                              macrosPerServing: {
                                kcal: log.kcalPerServing,
                                protein: log.proteinPerServing,
                                carbs: log.carbsPerServing,
                                fat: log.fatPerServing
                              }
                            },
                            log.servings <= 1 ? 0 : log.servings - 1,
                            'quick'
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-2 text-sm font-semibold active:scale-90"
                      >
                        −
                      </button>
                      <button
                        onClick={() =>
                          logOrUpdateDish(
                            win.slot,
                            {
                              id: log.dishId,
                              name: log.name,
                              defaultServing: 1,
                              unit: log.unit,
                              macrosPerServing: {
                                kcal: log.kcalPerServing,
                                protein: log.proteinPerServing,
                                carbs: log.carbsPerServing,
                                fat: log.fatPerServing
                              }
                            },
                            log.servings + 1,
                            'quick'
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-2 text-sm font-semibold active:scale-90"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {/* Open Extra Section Card Box (replaces fixed Snacks slot) */}
        <section
          id="meal-extra"
          className="overflow-hidden rounded-2xl border border-accent/35 bg-surface shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-border/70 bg-accent/5 px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" />
              <div>
                <span className="text-sm font-semibold">Extra</span>
                <span className="ml-2 text-[11px] text-muted">
                  Eggs, whey, sattu, canteen & more
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {extraLogs.length > 0 && (
                <span className="font-mono text-[11px] text-muted tabular-nums">
                  {extraKcal} kcal · <span className="text-accent">{extraProtein}g P</span>
                </span>
              )}
              <button
                onClick={() => setQuickAddSlot('extra')}
                className="inline-flex items-center gap-1 rounded-xl bg-accent px-2.5 py-1 text-[11px] font-semibold text-bg transition active:scale-95"
              >
                <Plus className="h-3 w-3" /> Add Extra
              </button>
            </div>
          </div>

          <div className="divide-y divide-border/50">
            {extraLogs.length === 0 ? (
              <div className="flex flex-wrap gap-1.5 px-4 py-3">
                {sortedQuickFoods.slice(0, 4).map((food) => (
                  <button
                    key={food.id}
                    onClick={() => handleQuickAddFood('extra', food)}
                    className="rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-medium transition hover:border-accent hover:text-accent active:scale-95"
                  >
                    + {food.name.replace(' (1 scoop)', '').replace(' (50g)', '')}
                  </button>
                ))}
              </div>
            ) : (
              extraLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between px-4 py-2.5"
                >
                  <button
                    onClick={() => setEditingServingLog(log)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span className="truncate text-sm font-medium">{log.name}</span>
                    <span className="shrink-0 rounded-md bg-accent/20 px-1.5 py-0.5 font-mono text-xs font-semibold text-accent tabular-nums">
                      ({log.servings})
                    </span>
                    <span className="text-[11px] text-muted tabular-nums">
                      {Math.round(log.kcal)} kcal · {Math.round(log.protein)}g P
                    </span>
                  </button>
                  <div className="ml-2 flex items-center gap-1">
                    <button
                      onClick={() =>
                        logOrUpdateDish(
                          'extra',
                          {
                            id: log.dishId,
                            name: log.name,
                            defaultServing: 1,
                            unit: log.unit,
                            macrosPerServing: {
                              kcal: log.kcalPerServing,
                              protein: log.proteinPerServing,
                              carbs: log.carbsPerServing,
                              fat: log.fatPerServing
                            }
                          },
                          log.servings <= 1 ? 0 : log.servings - 1,
                          'quick'
                        )
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-2 text-sm font-semibold active:scale-90"
                    >
                      −
                    </button>
                    <button
                      onClick={() =>
                        logOrUpdateDish(
                          'extra',
                          {
                            id: log.dishId,
                            name: log.name,
                            defaultServing: 1,
                            unit: log.unit,
                            macrosPerServing: {
                              kcal: log.kcalPerServing,
                              protein: log.proteinPerServing,
                              carbs: log.carbsPerServing,
                              fat: log.fatPerServing
                            }
                          },
                          log.servings + 1,
                          'quick'
                        )
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-2 text-sm font-semibold active:scale-90"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Month Calendar Picker Modal */}
      <DateCalendarModal
        open={calendarOpen}
        selectedDate={selectedDate}
        onSelect={setSelectedDate}
        onClose={() => setCalendarOpen(false)}
      />

      {/* Switch Split Modal (Today Only) */}
      <AnimatePresence>
        {switchSplitOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
            onClick={() => setSwitchSplitOpen(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-border bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">Switch Today&apos;s Split</h3>
                  <p className="text-xs text-muted">
                    Overrides only this day — your rolling order stays intact.
                  </p>
                </div>
                <button
                  onClick={() => setSwitchSplitOpen(false)}
                  className="text-muted hover:text-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {sortedTemplates.map((tpl) => {
                  const isCurrent = activeSplitInfo.template?.id === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      onClick={async () => {
                        await db.settings.update(1, {
                          activeSplitOverrideId: tpl.id,
                          activeSplitOverrideDate: selectedDate
                        });
                        setSwitchSplitOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                        isCurrent
                          ? 'border-primary bg-primary/10'
                          : 'border-border bg-surface-2 hover:border-primary/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{tpl.name}</p>
                        <p className="text-[11px] text-muted">
                          {tpl.exercises.length} exercises · {tpl.plannedTime}
                        </p>
                      </div>
                      {isCurrent && <Check className="h-4 w-4 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tap-number Serving Quick Picker Modal */}
      <AnimatePresence>
        {editingServingLog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
            onClick={() => setEditingServingLog(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-border bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">{editingServingLog.name}</h3>
                  <p className="text-xs text-muted tabular-nums">
                    {editingServingLog.kcalPerServing} kcal · {editingServingLog.proteinPerServing}g P per {editingServingLog.unit}
                  </p>
                </div>
                <button
                  onClick={() => setEditingServingLog(null)}
                  className="rounded-lg p-1 text-muted hover:text-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-5 gap-2">
                {[0, 0.5, 1, 2, 3].map((val) => (
                  <button
                    key={val}
                    onClick={async () => {
                      await logOrUpdateDish(
                        editingServingLog.slot,
                        {
                          id: editingServingLog.dishId,
                          name: editingServingLog.name,
                          defaultServing: 1,
                          unit: editingServingLog.unit,
                          macrosPerServing: {
                            kcal: editingServingLog.kcalPerServing,
                            protein: editingServingLog.proteinPerServing,
                            carbs: editingServingLog.carbsPerServing,
                            fat: editingServingLog.fatPerServing
                          }
                        },
                        val,
                        editingServingLog.source
                      );
                      setEditingServingLog(null);
                    }}
                    className={`rounded-xl border py-2.5 text-sm font-semibold tabular-nums transition active:scale-95 ${
                      val === 0
                        ? 'border-danger/40 bg-danger/10 text-danger'
                        : editingServingLog.servings === val
                        ? 'border-primary bg-primary/20 text-primary'
                        : 'border-border bg-surface-2 text-text'
                    }`}
                  >
                    {val === 0 ? 'Unlog' : val}
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Today-Only Dish Substitution Modal */}
      <AnimatePresence>
        {subTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
            onClick={() => setSubTarget(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-border bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">Replace for Today Only</h3>
                  <p className="text-xs text-muted">
                    {subTarget.dish.name} → custom dish (master menu stays intact)
                  </p>
                </div>
                <button onClick={() => setSubTarget(null)} className="text-muted hover:text-text">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 space-y-2.5">
                <input
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="e.g., Tofu Curry"
                  className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-muted">
                    kcal / serving
                    <input
                      type="number"
                      value={subKcal}
                      onChange={(e) => setSubKcal(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none focus:border-primary"
                    />
                  </label>
                  <label className="text-xs text-muted">
                    protein (g)
                    <input
                      type="number"
                      value={subProtein}
                      onChange={(e) => setSubProtein(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none focus:border-primary"
                    />
                  </label>
                </div>
                <button
                  onClick={handleSaveSubstitution}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-bg transition active:scale-95"
                >
                  <Check className="h-4 w-4" /> Swap for Today
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Add & Favorites Modal */}
      <AnimatePresence>
        {quickAddSlot && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
            onClick={() => setQuickAddSlot(null)}
          >
            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold capitalize">
                  Quick Add → {quickAddSlot}
                </h3>
                <button onClick={() => setQuickAddSlot(null)} className="text-muted hover:text-text">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 space-y-1.5">
                {sortedQuickFoods.map((food) => (
                  <div
                    key={food.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-surface-2 px-3 py-2"
                  >
                    <button
                      onClick={() => handleQuickAddFood(quickAddSlot, food)}
                      className="flex min-w-0 flex-1 flex-col text-left"
                    >
                      <span className="truncate text-sm font-medium">{food.name}</span>
                      <span className="text-[11px] text-muted tabular-nums">
                        {food.defaultServing} {food.unit} · {Math.round(food.macrosPerServing.kcal * food.defaultServing)} kcal ·{' '}
                        {Math.round(food.macrosPerServing.protein * food.defaultServing)}g P
                      </span>
                    </button>
                    <button
                      onClick={() =>
                        food.id && db.quickFoods.update(food.id, { favorite: !food.favorite })
                      }
                      className={`p-1.5 ${food.favorite ? 'text-warning' : 'text-muted/50'}`}
                      aria-label="Toggle favorite"
                    >
                      <Star className="h-4 w-4" fill={food.favorite ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-4 border-t border-border pt-3">
                <p className="text-xs font-medium text-muted">Custom Canteen / Extra Item</p>
                <div className="mt-2 space-y-2">
                  <input
                    value={customQuickName}
                    onChange={(e) => setCustomQuickName(e.target.value)}
                    placeholder="e.g., Paneer Roll"
                    className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={customQuickKcal}
                      onChange={(e) => setCustomQuickKcal(e.target.value)}
                      placeholder="kcal"
                      className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary"
                    />
                    <input
                      type="number"
                      value={customQuickProtein}
                      onChange={(e) => setCustomQuickProtein(e.target.value)}
                      placeholder="Protein (g)"
                      className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleCustomQuickAdd(quickAddSlot, false)}
                      className="flex-1 rounded-xl border border-border bg-surface-2 py-2 text-xs font-semibold transition active:scale-95"
                    >
                      Log Once
                    </button>
                    <button
                      onClick={() => handleCustomQuickAdd(quickAddSlot, true)}
                      className="flex-1 rounded-xl bg-primary py-2 text-xs font-semibold text-bg transition active:scale-95"
                    >
                      Log + Pin Favorite
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
