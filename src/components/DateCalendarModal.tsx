import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { db } from '../db';
import { formatDateISO } from '../lib/dates';

interface DateCalendarModalProps {
  open: boolean;
  selectedDate: string;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const DAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function DateCalendarModal({
  open,
  selectedDate,
  onSelect,
  onClose
}: DateCalendarModalProps) {
  const [initY, initM] = selectedDate.split('-').map(Number);
  const [viewYear, setViewYear] = useState(initY);
  const [viewMonth, setViewMonth] = useState(initM - 1); // 0..11

  const todayISO = formatDateISO();

  const monthStart = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`;
  const monthEnd = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-31`;

  const logs = useLiveQuery(
    () => (open ? db.mealDishLogs.where('date').between(monthStart, monthEnd, true, true).toArray() : []),
    [open, monthStart, monthEnd]
  );
  const workouts = useLiveQuery(
    () => (open ? db.workoutSessions.where('date').between(monthStart, monthEnd, true, true).toArray() : []),
    [open, monthStart, monthEnd]
  );
  const cardio = useLiveQuery(
    () => (open ? db.cardioSessions.where('date').between(monthStart, monthEnd, true, true).toArray() : []),
    [open, monthStart, monthEnd]
  );

  const mealDates = useMemo(() => new Set((logs ?? []).map((l) => l.date)), [logs]);
  const gymDates = useMemo(() => {
    const s = new Set<string>();
    (workouts ?? []).forEach((w) => {
      if (w.status === 'completed') s.add(w.date);
    });
    (cardio ?? []).forEach((c) => s.add(c.date));
    return s;
  }, [workouts, cardio]);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const leadingNulls = (first.getDay() + 6) % 7; // Monday = 0
    const arr: (string | null)[] = Array(leadingNulls).fill(null);
    for (let d = 1; d <= totalDays; d++) {
      arr.push(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [viewYear, viewMonth]);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-border bg-surface p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={prevMonth}
                  className="rounded-xl bg-surface-2 p-1.5 text-muted hover:text-text"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[130px] text-center text-sm font-semibold">
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </span>
                <button
                  onClick={nextMonth}
                  className="rounded-xl bg-surface-2 p-1.5 text-muted hover:text-text"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <button onClick={onClose} className="rounded-xl p-1.5 text-muted hover:text-text">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted">
              {DAY_HEADERS.map((h, i) => (
                <span key={i} className="py-1">
                  {h}
                </span>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1">
              {cells.map((iso, idx) => {
                if (!iso) return <div key={`empty-${idx}`} className="h-10" />;
                const dayNum = Number(iso.slice(8, 10));
                const isSelected = iso === selectedDate;
                const isTodayCell = iso === todayISO;
                const hasMeal = mealDates.has(iso);
                const hasGym = gymDates.has(iso);

                return (
                  <button
                    key={iso}
                    onClick={() => {
                      onSelect(iso);
                      onClose();
                    }}
                    className={`flex h-10 flex-col items-center justify-center rounded-xl text-xs font-medium transition active:scale-95 ${
                      isSelected
                        ? 'bg-primary font-bold text-bg shadow-sm'
                        : isTodayCell
                        ? 'border border-primary/60 bg-primary/10 text-primary'
                        : 'hover:bg-surface-2'
                    }`}
                  >
                    <span className="tabular-nums">{dayNum}</span>
                    <span className="mt-0.5 flex gap-0.5">
                      {hasMeal && (
                        <span
                          className={`h-1 w-1 rounded-full ${
                            isSelected ? 'bg-bg' : 'bg-accent'
                          }`}
                        />
                      )}
                      {hasGym && (
                        <span
                          className={`h-1 w-1 rounded-full ${
                            isSelected ? 'bg-bg' : 'bg-success'
                          }`}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-[11px] text-muted">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-accent" /> Meals
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-success" /> Gym / Cardio
                </span>
              </div>
              <button
                onClick={() => {
                  onSelect(todayISO);
                  onClose();
                }}
                className="font-semibold text-primary hover:underline"
              >
                Jump to Today
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
