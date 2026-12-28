import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Upload, Check, Plus, Trash2, FileText, Calendar } from 'lucide-react';
import { db } from '../db';
import type { AppSettings, MealSlot, MessDishItem, Weekday } from '../types';
import { MEAL_SLOTS, WEEKDAYS } from '../lib/dates';
import {
  buildDishItem,
  extractTextFromPdfFile,
  parseWeeklyMessMenu,
  type ParsedMenuTable
} from '../lib/pdfParser';

interface MessMenuImporterProps {
  settings: AppSettings;
  onSaved?: () => void;
}

const SCHEDULED_SLOTS = MEAL_SLOTS.filter((m) => m.slot !== 'extra');

export function MessMenuImporter({ settings, onSaved }: MessMenuImporterProps) {
  const existingMenu = useLiveQuery(() => db.messMenu.toArray(), []);
  const monthlyMenu = useLiveQuery(() => db.monthlyMessMenu.toArray(), []);

  const [rawText, setRawText] = useState('');
  const [previewTable, setPreviewTable] = useState<ParsedMenuTable | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [newDishDraft, setNewDishDraft] = useState<Record<string, string>>({});

  // Monthly calendar day editor (1..31)
  const [selectedDayOfMonth, setSelectedDayOfMonth] = useState<number>(() => new Date().getDate());
  const [monthDishInput, setMonthDishInput] = useState<Record<string, string>>({});

  const mode = settings.messMenuMode ?? 'weekday';

  async function handlePdfUpload(file: File | undefined) {
    if (!file) return;
    setExtracting(true);
    setStatusMsg('');
    try {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const text = await extractTextFromPdfFile(file);
        setRawText(text);
        const parsed = parseWeeklyMessMenu(text);
        setPreviewTable(parsed);
        setStatusMsg(`Extracted text from ${file.name}. Review & edit before saving.`);
      } else {
        const text = await file.text();
        setRawText(text);
        setPreviewTable(parseWeeklyMessMenu(text));
        setStatusMsg(`Loaded ${file.name}. Review & edit before saving.`);
      }
    } catch {
      setStatusMsg('Could not parse file. Try pasting text, CSV, or JSON directly.');
    } finally {
      setExtracting(false);
    }
  }

  function handleParseText() {
    if (!rawText.trim()) return;
    setPreviewTable(parseWeeklyMessMenu(rawText));
    setStatusMsg('Parsed into weekday × meal table. Inspect & edit before saving.');
  }

  function loadCurrentMenuForEdit() {
    const table = parseWeeklyMessMenu('');
    for (const entry of existingMenu ?? []) {
      if (entry.slot === 'extra') continue;
      table[entry.weekday][entry.slot] = entry.dishes.map((d) => ({
        ...d,
        macrosPerServing: { ...d.macrosPerServing }
      }));
    }
    setPreviewTable(table);
    setStatusMsg('Loaded current saved weekly menu for safe editing.');
  }

  function updateDishField(
    day: Weekday,
    slot: MealSlot,
    idx: number,
    patch: Partial<MessDishItem> & { kcal?: number; protein?: number }
  ) {
    if (!previewTable) return;
    const nextDishes = previewTable[day][slot].map((d, i) => {
      if (i !== idx) return d;
      return {
        ...d,
        ...patch,
        macrosPerServing: {
          ...d.macrosPerServing,
          ...(patch.kcal !== undefined ? { kcal: patch.kcal } : {}),
          ...(patch.protein !== undefined ? { protein: patch.protein } : {})
        }
      };
    });
    setPreviewTable({
      ...previewTable,
      [day]: { ...previewTable[day], [slot]: nextDishes }
    });
  }

  function removeDish(day: Weekday, slot: MealSlot, idx: number) {
    if (!previewTable) return;
    setPreviewTable({
      ...previewTable,
      [day]: {
        ...previewTable[day],
        [slot]: previewTable[day][slot].filter((_, i) => i !== idx)
      }
    });
  }

  function addDish(day: Weekday, slot: MealSlot) {
    if (!previewTable) return;
    const key = `${day}-${slot}`;
    const name = (newDishDraft[key] || '').trim();
    if (!name) return;
    const list = previewTable[day][slot];
    setPreviewTable({
      ...previewTable,
      [day]: {
        ...previewTable[day],
        [slot]: [...list, buildDishItem(name, key, Date.now())]
      }
    });
    setNewDishDraft((prev) => ({ ...prev, [key]: '' }));
  }

  async function saveReviewedMenu() {
    if (!previewTable) return;
    const now = Date.now();
    for (const day of WEEKDAYS) {
      for (const m of SCHEDULED_SLOTS) {
        const dishes = previewTable[day.key][m.slot];
        if (dishes.length === 0) continue;
        const existing = await db.messMenu
          .where('[weekday+slot]')
          .equals([day.key, m.slot])
          .first();
        if (existing?.id) {
          await db.messMenu.update(existing.id, { dishes, updatedAt: now });
        } else {
          await db.messMenu.add({ weekday: day.key, slot: m.slot, dishes, updatedAt: now });
        }
      }
    }
    setStatusMsg('Weekly mess menu saved to Dexie!');
    setPreviewTable(null);
    onSaved?.();
  }

  async function addMonthlyDish(slot: MealSlot) {
    const name = (monthDishInput[slot] || '').trim();
    if (!name) return;
    const existing = await db.monthlyMessMenu
      .where('[dayOfMonth+slot]')
      .equals([selectedDayOfMonth, slot])
      .first();
    const newItem = buildDishItem(name, `m${selectedDayOfMonth}-${slot}`, Date.now());
    if (existing?.id) {
      await db.monthlyMessMenu.update(existing.id, {
        dishes: [...existing.dishes, newItem],
        updatedAt: Date.now()
      });
    } else {
      await db.monthlyMessMenu.add({
        dayOfMonth: selectedDayOfMonth,
        slot,
        dishes: [newItem],
        updatedAt: Date.now()
      });
    }
    setMonthDishInput((prev) => ({ ...prev, [slot]: '' }));
  }

  async function removeMonthlyDish(slot: MealSlot, idx: number) {
    const existing = await db.monthlyMessMenu
      .where('[dayOfMonth+slot]')
      .equals([selectedDayOfMonth, slot])
      .first();
    if (!existing?.id) return;
    await db.monthlyMessMenu.update(existing.id, {
      dishes: existing.dishes.filter((_, i) => i !== idx),
      updatedAt: Date.now()
    });
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="rounded-3xl border border-border bg-surface p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Mess Menu Manager</h2>
            <p className="text-xs text-muted">
              Switch between Weekday Rotation and Monthly Calendar (Days 1–31).
            </p>
          </div>
          <div className="flex rounded-xl bg-surface-2 p-1 text-xs font-semibold">
            <button
              onClick={() => db.settings.update(1, { messMenuMode: 'weekday' })}
              className={`rounded-lg px-3 py-1 transition ${
                mode === 'weekday' ? 'bg-primary text-bg' : 'text-muted hover:text-text'
              }`}
            >
              Weekday
            </button>
            <button
              onClick={() => db.settings.update(1, { messMenuMode: 'monthly' })}
              className={`rounded-lg px-3 py-1 transition ${
                mode === 'monthly' ? 'bg-primary text-bg' : 'text-muted hover:text-text'
              }`}
            >
              Monthly (1–31)
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-bg transition active:scale-95">
            <Upload className="h-3.5 w-3.5" />
            {extracting ? 'Extracting…' : 'Upload PDF / CSV / JSON'}
            <input
              type="file"
              accept=".pdf,.csv,.json,.txt,application/pdf,text/csv,application/json,text/plain"
              className="hidden"
              onChange={(e) => handlePdfUpload(e.target.files?.[0])}
            />
          </label>
          <button
            onClick={handleParseText}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3.5 py-2 text-xs font-semibold hover:border-primary"
          >
            <FileText className="h-3.5 w-3.5" /> Parse Text
          </button>
          <button
            onClick={loadCurrentMenuForEdit}
            className="rounded-xl border border-border bg-surface-2 px-3.5 py-2 text-xs font-semibold hover:border-primary"
          >
            Edit Saved Weekly Menu
          </button>
        </div>

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={4}
          placeholder={`Example:\nMonday\nBreakfast: Poha, Boiled Eggs, Milk\nLunch: Rice, Dal, Roti, Sabzi\nDinner: Roti, Paneer Curry, Rice`}
          className="mt-3 w-full rounded-2xl border border-border bg-surface-2 p-3 font-mono text-xs outline-none focus:border-primary"
        />

        {statusMsg && (
          <p className="mt-2 text-xs font-medium text-primary">{statusMsg}</p>
        )}
      </div>

      {/* Monthly Mess Calendar Editor (Days 1-31) */}
      {mode === 'monthly' && (
        <div className="space-y-3 rounded-3xl border border-accent/40 bg-surface p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-accent" />
            <div>
              <h3 className="text-sm font-semibold">Monthly Mess Calendar (Days 1–31)</h3>
              <p className="text-[11px] text-muted">
                Days with custom menus override the weekday fallback on the Today Dashboard.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-10">
            {Array.from({ length: 31 }).map((_, idx) => {
              const d = idx + 1;
              const hasCustom = (monthlyMenu ?? []).some(
                (m) => m.dayOfMonth === d && m.dishes.length > 0
              );
              const active = selectedDayOfMonth === d;
              return (
                <button
                  key={d}
                  onClick={() => setSelectedDayOfMonth(d)}
                  className={`rounded-xl py-2 font-mono text-xs font-semibold transition active:scale-95 ${
                    active
                      ? 'bg-accent text-bg'
                      : hasCustom
                      ? 'border border-accent/50 bg-accent/15 text-accent'
                      : 'border border-border bg-surface-2 text-muted hover:text-text'
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2.5 pt-1 md:grid-cols-3">
            {SCHEDULED_SLOTS.map((m) => {
              const entry = (monthlyMenu ?? []).find(
                (e) => e.dayOfMonth === selectedDayOfMonth && e.slot === m.slot
              );
              const dishes = entry?.dishes ?? [];
              return (
                <div key={m.slot} className="rounded-2xl border border-border bg-surface-2 p-3">
                  <span className="text-xs font-semibold">
                    Day {selectedDayOfMonth} · {m.label}
                  </span>
                  <div className="mt-2 space-y-1.5">
                    {dishes.map((d, idx) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-lg bg-surface px-2.5 py-1.5 text-xs"
                      >
                        <span className="truncate">{d.name}</span>
                        <button
                          onClick={() => removeMonthlyDish(m.slot, idx)}
                          className="ml-2 text-muted hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex gap-1 pt-1">
                      <input
                        value={monthDishInput[m.slot] || ''}
                        onChange={(e) =>
                          setMonthDishInput((prev) => ({ ...prev, [m.slot]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') addMonthlyDish(m.slot);
                        }}
                        placeholder="Add dish…"
                        className="min-w-0 flex-1 rounded-lg border border-dashed border-border bg-surface px-2 py-1 text-xs outline-none focus:border-accent"
                      />
                      <button
                        onClick={() => addMonthlyDish(m.slot)}
                        className="rounded-lg bg-accent px-2 py-1 text-bg"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mandatory Review & Edit Screen */}
      {previewTable && (
        <div className="space-y-3 rounded-3xl border border-primary/60 bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Mandatory Review & Edit</h3>
              <p className="text-xs text-muted">
                Inspect dishes & macro estimates. Nothing is written until you confirm save.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPreviewTable(null)}
                className="rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={saveReviewedMenu}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-bg active:scale-95"
              >
                <Check className="h-3.5 w-3.5" /> Confirm & Save
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {WEEKDAYS.map((day) => {
              const hasAny = SCHEDULED_SLOTS.some((m) => previewTable[day.key][m.slot].length > 0);
              return (
                <div
                  key={day.key}
                  className="rounded-2xl border border-border bg-surface-2/60 p-3"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      {day.label}
                    </span>
                    {!hasAny && <span className="text-[10px] text-muted">Unchanged (empty)</span>}
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                    {SCHEDULED_SLOTS.map((m) => {
                      const dishes = previewTable[day.key][m.slot];
                      const draftKey = `${day.key}-${m.slot}`;
                      return (
                        <div key={m.slot} className="rounded-xl border border-border bg-surface p-2.5">
                          <span className="text-[11px] font-semibold text-muted">{m.label}</span>
                          <div className="mt-1.5 space-y-1.5">
                            {dishes.map((d, idx) => (
                              <div key={d.id} className="flex items-center gap-1.5 text-xs">
                                <input
                                  value={d.name}
                                  onChange={(e) =>
                                    updateDishField(day.key, m.slot, idx, { name: e.target.value })
                                  }
                                  className="min-w-0 flex-1 rounded-lg border border-border bg-surface-2 px-2 py-1 text-xs outline-none focus:border-primary"
                                />
                                <input
                                  type="number"
                                  value={d.macrosPerServing.kcal}
                                  onChange={(e) =>
                                    updateDishField(day.key, m.slot, idx, {
                                      kcal: Number(e.target.value) || 0
                                    })
                                  }
                                  className="w-12 rounded-lg border border-border bg-surface-2 px-1 py-1 text-center font-mono text-[11px]"
                                  title="kcal/serving"
                                />
                                <input
                                  type="number"
                                  value={d.macrosPerServing.protein}
                                  onChange={(e) =>
                                    updateDishField(day.key, m.slot, idx, {
                                      protein: Number(e.target.value) || 0
                                    })
                                  }
                                  className="w-10 rounded-lg border border-border bg-surface-2 px-1 py-1 text-center font-mono text-[11px] text-primary"
                                  title="protein/serving"
                                />
                                <button
                                  onClick={() => removeDish(day.key, m.slot, idx)}
                                  className="p-1 text-muted hover:text-danger"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                            <div className="flex gap-1 pt-1">
                              <input
                                value={newDishDraft[draftKey] || ''}
                                onChange={(e) =>
                                  setNewDishDraft((prev) => ({
                                    ...prev,
                                    [draftKey]: e.target.value
                                  }))
                                }
                                placeholder="Add dish…"
                                className="min-w-0 flex-1 rounded-lg border border-dashed border-border bg-transparent px-2 py-1 text-[11px] outline-none focus:border-primary"
                              />
                              <button
                                onClick={() => addDish(day.key, m.slot)}
                                className="rounded-lg bg-surface-2 px-2 py-1 text-muted hover:text-text"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
