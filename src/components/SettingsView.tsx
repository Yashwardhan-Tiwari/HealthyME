import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  Upload,
  Palette,
  CalendarOff,
  Trash2,
  Share2,
  Bell,
  Dumbbell,
  Tag,
  Activity,
  Plus,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { db } from '../db';
import type { AppSettings, MealWindowConfig, MuscleGroup, ThemeId } from '../types';
import { THEMES, applyThemeToDocument } from '../lib/themes';
import {
  exportFullBackupJSON,
  exportLogsCSV,
  generatePersonalOSSnapshotBundle,
  importBackupJSONSafe,
  triggerFileDownload
} from '../lib/syncBridge';
import { formatDateISO } from '../lib/dates';
import { scheduleTodayMealNotifications } from '../lib/notifications';
import { BloodTestTracker } from './BloodTestTracker';

interface SettingsViewProps {
  settings: AppSettings;
}

export function SettingsView({ settings }: SettingsViewProps) {
  const holidays = useLiveQuery(() => db.holidayRanges.toArray(), []);
  const muscleGroups = useLiveQuery(() => db.muscleGroups.toArray(), []);
  const exercises = useLiveQuery(() => db.exerciseLibrary.orderBy('name').toArray(), []);

  const [statusMsg, setStatusMsg] = useState('');
  const [holidayLabel, setHolidayLabel] = useState('Home Break');
  const [holidayStart, setHolidayStart] = useState(() => formatDateISO());
  const [holidayEnd, setHolidayEnd] = useState(() => formatDateISO());

  // Expandable sections inside Settings
  const [musclesOpen, setMusclesOpen] = useState(false);
  const [exercisesOpen, setExercisesOpen] = useState(false);
  const [bloodOpen, setBloodOpen] = useState(false);

  // New muscle group draft
  const [mgName, setMgName] = useState('');
  const [mgDesc, setMgDesc] = useState('');
  const [mgColor, setMgColor] = useState('#22d3ee');

  // New exercise draft
  const [exSearch, setExSearch] = useState('');
  const [exName, setExName] = useState('');
  const [exPrimary, setExPrimary] = useState('chest');
  const [exEquip, setExEquip] = useState('Barbell');
  const [exInc, setExInc] = useState('2.5');

  const muscleMap = useMemo(() => {
    const m = new Map<string, MuscleGroup>();
    for (const mg of muscleGroups ?? []) m.set(mg.key, mg);
    return m;
  }, [muscleGroups]);

  const filteredExercises = useMemo(() => {
    const q = exSearch.trim().toLowerCase();
    return (exercises ?? []).filter(
      (e) =>
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.primaryMuscle.toLowerCase().includes(q) ||
        e.equipment.toLowerCase().includes(q)
    );
  }, [exercises, exSearch]);

  async function updateSettings(patch: Partial<AppSettings>) {
    await db.settings.update(1, patch);
    if (patch.theme || patch.customPrimary !== undefined || patch.customAccent !== undefined) {
      applyThemeToDocument(
        (patch.theme ?? settings.theme) as ThemeId,
        patch.customPrimary !== undefined ? patch.customPrimary : settings.customPrimary,
        patch.customAccent !== undefined ? patch.customAccent : settings.customAccent
      );
    }
    if (patch.mealWindows) {
      scheduleTodayMealNotifications(patch.mealWindows);
    }
  }

  function updateMealWindow(idx: number, patch: Partial<MealWindowConfig>) {
    const next = settings.mealWindows.map((w, i) => (i === idx ? { ...w, ...patch } : w));
    updateSettings({ mealWindows: next });
  }

  async function addHolidayRange() {
    if (!holidayStart || !holidayEnd || holidayEnd < holidayStart) return;
    await db.holidayRanges.add({
      label: holidayLabel.trim() || 'Holiday',
      startDate: holidayStart,
      endDate: holidayEnd,
      createdAt: Date.now()
    });
    setStatusMsg('Holiday range added. Mess notifications muted during those dates.');
    scheduleTodayMealNotifications(settings.mealWindows);
  }

  async function handleAddMuscleGroup() {
    if (!mgName.trim()) return;
    const key = mgName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const existing = await db.muscleGroups.where('key').equals(key).first();
    if (existing) {
      setStatusMsg(`Muscle group "${mgName.trim()}" already exists.`);
      return;
    }
    await db.muscleGroups.add({
      key,
      name: mgName.trim(),
      description: mgDesc.trim() || 'Custom muscle group',
      color: mgColor,
      isDefault: false
    });
    setMgName('');
    setMgDesc('');
    setStatusMsg(`Added muscle group "${mgName.trim()}".`);
  }

  async function handleAddExercise() {
    if (!exName.trim()) return;
    await db.exerciseLibrary.add({
      name: exName.trim(),
      primaryMuscle: exPrimary,
      secondaryMuscles: [],
      equipment: exEquip.trim() || 'Other',
      defaultIncrementKg: Math.max(0, Number(exInc) || 0),
      createdAt: Date.now()
    });
    setStatusMsg(`Added "${exName.trim()}" to All Exercises library.`);
    setExName('');
  }

  async function handleExportPersonalOS() {
    const bundle = await generatePersonalOSSnapshotBundle();
    triggerFileDownload(
      JSON.stringify(bundle, null, 2),
      `healthyme-personal-os-sync-${formatDateISO()}.json`,
      'application/json'
    );
    await db.settings.update(1, { lastSyncSnapshotAt: Date.now() });
    setStatusMsg(`Exported ${bundle.records.length} PersonalOSSyncRecord snapshots.`);
  }

  async function handleRestoreBackup(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const result = await importBackupJSONSafe(text);
      setStatusMsg(`Restore complete: ${result.added} added, ${result.skipped} duplicates skipped.`);
    } catch {
      setStatusMsg('Invalid backup JSON file.');
    }
  }

  return (
    <div className="space-y-4 pb-6">
      {statusMsg && (
        <div className="rounded-2xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-xs font-medium text-primary">
          {statusMsg}
        </div>
      )}

      {/* Muscle Groups & Colors */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-sm">
        <button
          onClick={() => setMusclesOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Tag className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold">Muscle Groups & Colors</h3>
              <p className="text-[11px] text-muted">
                {(muscleGroups ?? []).length} groups · editable tags & hex colors
              </p>
            </div>
          </div>
          {musclesOpen ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
        </button>

        {musclesOpen && (
          <div className="space-y-3 border-t border-border p-4">
            <div className="space-y-2">
              {(muscleGroups ?? []).map((mg) => (
                <div
                  key={mg.id}
                  className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface-2 p-2.5 text-xs"
                >
                  <input
                    type="color"
                    value={mg.color}
                    onChange={(e) => mg.id && db.muscleGroups.update(mg.id, { color: e.target.value })}
                    className="h-7 w-9 cursor-pointer rounded-lg border border-border bg-transparent"
                  />
                  <input
                    value={mg.name}
                    onChange={(e) => mg.id && db.muscleGroups.update(mg.id, { name: e.target.value })}
                    className="w-28 rounded-lg border border-border bg-surface px-2 py-1 font-semibold outline-none focus:border-primary"
                  />
                  <input
                    value={mg.description}
                    onChange={(e) =>
                      mg.id && db.muscleGroups.update(mg.id, { description: e.target.value })
                    }
                    className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-1 text-muted outline-none focus:border-primary"
                  />
                  <button
                    onClick={() => mg.id && db.muscleGroups.delete(mg.id)}
                    className="p-1.5 text-muted hover:text-danger"
                    title="Delete muscle group"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-12 gap-2 border-t border-border pt-3 text-xs">
              <input
                type="color"
                value={mgColor}
                onChange={(e) => setMgColor(e.target.value)}
                className="col-span-2 h-9 w-full cursor-pointer rounded-xl border border-border bg-transparent"
              />
              <input
                value={mgName}
                onChange={(e) => setMgName(e.target.value)}
                placeholder="New group name"
                className="col-span-4 rounded-xl border border-border bg-surface-2 px-2.5 py-2 outline-none focus:border-primary"
              />
              <input
                value={mgDesc}
                onChange={(e) => setMgDesc(e.target.value)}
                placeholder="Description"
                className="col-span-4 rounded-xl border border-border bg-surface-2 px-2.5 py-2 outline-none focus:border-primary"
              />
              <button
                onClick={handleAddMuscleGroup}
                className="col-span-2 flex items-center justify-center rounded-xl bg-primary font-semibold text-bg active:scale-95"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* All Exercises Library */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-sm">
        <button
          onClick={() => setExercisesOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Dumbbell className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold">All Exercises Library</h3>
              <p className="text-[11px] text-muted">
                {(exercises ?? []).length} exercises · synced with templates &amp; swap picker
              </p>
            </div>
          </div>
          {exercisesOpen ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
        </button>

        {exercisesOpen && (
          <div className="space-y-3 border-t border-border p-4">
            <div className="space-y-2 rounded-2xl border border-border bg-surface-2/60 p-3 text-xs">
              <p className="font-semibold text-text">Add Custom Exercise</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={exName}
                  onChange={(e) => setExName(e.target.value)}
                  placeholder="Exercise name"
                  className="col-span-2 rounded-xl border border-border bg-surface px-3 py-2 outline-none focus:border-primary"
                />
                <select
                  value={exPrimary}
                  onChange={(e) => setExPrimary(e.target.value)}
                  className="rounded-xl border border-border bg-surface px-2.5 py-2 outline-none"
                >
                  {(muscleGroups ?? []).map((mg) => (
                    <option key={mg.key} value={mg.key}>
                      {mg.name}
                    </option>
                  ))}
                </select>
                <input
                  value={exEquip}
                  onChange={(e) => setExEquip(e.target.value)}
                  placeholder="Equipment (e.g. Cable)"
                  className="rounded-xl border border-border bg-surface px-2.5 py-2 outline-none focus:border-primary"
                />
                <input
                  type="number"
                  step="0.5"
                  value={exInc}
                  onChange={(e) => setExInc(e.target.value)}
                  placeholder="Increment kg"
                  className="rounded-xl border border-border bg-surface px-2.5 py-2 font-mono outline-none focus:border-primary"
                />
                <button
                  onClick={handleAddExercise}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-primary font-semibold text-bg active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Exercise
                </button>
              </div>
            </div>

            <input
              value={exSearch}
              onChange={(e) => setExSearch(e.target.value)}
              placeholder="Search exercises, muscle, equipment…"
              className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs outline-none focus:border-primary"
            />

            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {filteredExercises.map((ex) => {
                const mg = muscleMap.get(ex.primaryMuscle);
                return (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{ex.name}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {mg && (
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{ backgroundColor: `${mg.color}22`, color: mg.color }}
                          >
                            {mg.name}
                          </span>
                        )}
                        <span className="text-[10px] text-muted">
                          {ex.equipment} · ±{ex.defaultIncrementKg}kg
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => ex.id && db.exerciseLibrary.delete(ex.id)}
                      className="p-1.5 text-muted hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Hidden / Advanced Modules → Blood Test Tracker */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-sm">
        <button
          onClick={() => setBloodOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-danger/15 text-danger">
              <Activity className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold">Hidden / Advanced: Blood Test Tracker</h3>
              <p className="text-[11px] text-muted">
                Schema-less PDF parser · hidden from bottom nav by default
              </p>
            </div>
          </div>
          {bloodOpen ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
        </button>

        {bloodOpen && (
          <div className="space-y-3 border-t border-border p-4">
            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-surface-2 px-3.5 py-2.5 text-xs">
              <span className="font-medium">Pin Blood tab to bottom navigation bar</span>
              <input
                type="checkbox"
                checked={Boolean(settings.showBloodTab)}
                onChange={(e) => updateSettings({ showBloodTab: e.target.checked })}
                className="h-4 w-4 accent-primary"
              />
            </label>
            <BloodTestTracker />
          </div>
        )}
      </section>

      {/* Profile & Daily Targets */}
      <section className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <h3 className="text-sm font-semibold">Profile & Daily Targets</h3>
        <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
          <label className="text-muted">
            Daily kcal
            <input
              type="number"
              value={settings.dailyKcalTarget}
              onChange={(e) => updateSettings({ dailyKcalTarget: Number(e.target.value) || 2750 })}
              className="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-sm text-text outline-none focus:border-primary"
            />
          </label>
          <label className="text-muted">
            Protein (g)
            <input
              type="number"
              value={settings.dailyProteinTarget}
              onChange={(e) => updateSettings({ dailyProteinTarget: Number(e.target.value) || 120 })}
              className="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-sm text-text outline-none focus:border-primary"
            />
          </label>
          <label className="text-muted">
            Step Goal
            <input
              type="number"
              value={settings.dailyStepGoal}
              onChange={(e) => updateSettings({ dailyStepGoal: Number(e.target.value) || 5000 })}
              className="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-sm text-text outline-none focus:border-primary"
            />
          </label>
          <label className="text-muted">
            Baseline Weight (kg)
            <input
              type="number"
              step="0.5"
              value={settings.weightKg}
              onChange={(e) => updateSettings({ weightKg: Number(e.target.value) || 65 })}
              className="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-sm text-text outline-none focus:border-primary"
            />
          </label>
          <label className="text-muted">
            Plate Step (kg)
            <input
              type="number"
              step="0.5"
              value={settings.plateIncrementKg}
              onChange={(e) => updateSettings({ plateIncrementKg: Number(e.target.value) || 2.5 })}
              className="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-sm text-text outline-none focus:border-primary"
            />
          </label>
          <label className="text-muted">
            Default Gym Time
            <input
              type="time"
              value={settings.defaultGymPlannedTime}
              onChange={(e) => updateSettings({ defaultGymPlannedTime: e.target.value })}
              className="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-sm text-text outline-none focus:border-primary"
            />
          </label>
        </div>
      </section>

      {/* Meal Windows */}
      <section className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <Bell className="h-4 w-4 text-accent" /> Hostel Meal Windows
        </h3>
        <div className="mt-3 space-y-2">
          {settings.mealWindows
            .filter((w) => w.slot !== 'extra')
            .map((win) => {
              const origIdx = settings.mealWindows.findIndex((x) => x.slot === win.slot);
              return (
                <div
                  key={win.slot}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface-2 px-3 py-2 text-xs"
                >
                  <span className="w-20 font-semibold">{win.label}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="time"
                      value={win.start}
                      onChange={(e) => updateMealWindow(origIdx, { start: e.target.value })}
                      className="rounded-lg border border-border bg-surface px-2 py-1 font-mono"
                    />
                    <span className="text-muted">–</span>
                    <input
                      type="time"
                      value={win.end}
                      onChange={(e) => updateMealWindow(origIdx, { end: e.target.value })}
                      className="rounded-lg border border-border bg-surface px-2 py-1 font-mono"
                    />
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-muted">
                    <input
                      type="checkbox"
                      checked={win.notificationsEnabled}
                      onChange={(e) =>
                        updateMealWindow(origIdx, { notificationsEnabled: e.target.checked })
                      }
                      className="accent-primary"
                    />
                    Notify
                  </label>
                </div>
              );
            })}
        </div>
      </section>

      {/* Holiday / Home Mode */}
      <section className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <CalendarOff className="h-4 w-4 text-warning" /> Holiday / Home Mode
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            value={holidayLabel}
            onChange={(e) => setHolidayLabel(e.target.value)}
            placeholder="Label (e.g., Sem Break)"
            className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs outline-none focus:border-primary"
          />
          <input
            type="date"
            value={holidayStart}
            onChange={(e) => setHolidayStart(e.target.value)}
            className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs outline-none focus:border-primary"
          />
          <input
            type="date"
            value={holidayEnd}
            onChange={(e) => setHolidayEnd(e.target.value)}
            className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs outline-none focus:border-primary"
          />
        </div>
        <button
          onClick={addHolidayRange}
          className="mt-2 rounded-xl bg-surface-2 px-3.5 py-2 text-xs font-semibold hover:bg-border"
        >
          Add Holiday Range
        </button>

        {(holidays ?? []).length > 0 && (
          <div className="mt-3 space-y-1.5">
            {(holidays ?? []).map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs"
              >
                <span>
                  <strong>{h.label}</strong> · {h.startDate} → {h.endDate}
                </span>
                <button
                  onClick={() => h.id && db.holidayRanges.delete(h.id)}
                  className="text-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Themes & Colors */}
      <section className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <Palette className="h-4 w-4 text-primary" /> Themes & Colors
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {THEMES.map((t) => {
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                onClick={() =>
                  updateSettings({ theme: t.id, customPrimary: undefined, customAccent: undefined })
                }
                className={`rounded-2xl border p-2.5 text-left transition ${
                  active ? 'border-primary ring-1 ring-primary/50' : 'border-border bg-surface-2'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{t.name}</span>
                  <span className="flex gap-1">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: t.primary }} />
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: t.accent }} />
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] text-muted">{t.tagline}</p>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 text-muted">
            Primary
            <input
              type="color"
              value={settings.customPrimary || '#22d3ee'}
              onChange={(e) => updateSettings({ customPrimary: e.target.value })}
              className="h-7 w-10 cursor-pointer rounded border border-border bg-transparent"
            />
          </label>
          <label className="flex items-center gap-2 text-muted">
            Accent
            <input
              type="color"
              value={settings.customAccent || '#a78bfa'}
              onChange={(e) => updateSettings({ customAccent: e.target.value })}
              className="h-7 w-10 cursor-pointer rounded border border-border bg-transparent"
            />
          </label>
        </div>
      </section>

      {/* Personal OS SyncBridge (Hooks ready; external sync deferred) */}
      <section className="rounded-3xl border border-primary/30 bg-surface p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Share2 className="h-4 w-4 text-primary" /> Personal OS Bridge (Ready)
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Local JSON snapshot export using standardized `PersonalOSSyncRecord` schema.
            </p>
          </div>
          <button
            onClick={handleExportPersonalOS}
            className="shrink-0 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-bg active:scale-95"
          >
            Export JSON
          </button>
        </div>
      </section>

      {/* Data Ownership */}
      <section className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <h3 className="text-sm font-semibold">Data Ownership (100% Local Dexie)</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={exportFullBackupJSON}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surface-2 px-3.5 py-2 text-xs font-semibold hover:bg-border"
          >
            <Download className="h-3.5 w-3.5" /> Backup JSON
          </button>
          <button
            onClick={exportLogsCSV}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surface-2 px-3.5 py-2 text-xs font-semibold hover:bg-border"
          >
            <Download className="h-3.5 w-3.5" /> Export Logs CSV
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-primary/50 bg-primary/10 px-3.5 py-2 text-xs font-semibold text-primary">
            <Upload className="h-3.5 w-3.5" /> Restore JSON (Safe)
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => handleRestoreBackup(e.target.files?.[0])}
            />
          </label>
        </div>
      </section>
    </div>
  );
}
