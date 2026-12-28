import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UtensilsCrossed,
  Dumbbell,
  FileSpreadsheet,
  Activity,
  Settings as SettingsIcon
} from 'lucide-react';
import { db, DEFAULT_SETTINGS, seedDatabaseIfEmpty } from './db';
import type { MealSlot } from './types';
import { applyThemeToDocument } from './lib/themes';
import {
  registerNotificationTapListener,
  scheduleTodayMealNotifications
} from './lib/notifications';
import { syncTodayActivityFromHealthConnect } from './lib/healthConnect';
import { TodayDashboard } from './components/TodayDashboard';
import { GymLogger } from './components/GymLogger';
import { MessMenuImporter } from './components/MessMenuImporter';
import { BloodTestTracker } from './components/BloodTestTracker';
import { SettingsView } from './components/SettingsView';

type TabId = 'today' | 'gym' | 'menu' | 'blood' | 'settings';

export default function App() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<TabId>('today');
  const [focusMealSlot, setFocusMealSlot] = useState<MealSlot | null>(null);

  const settings = useLiveQuery(() => db.settings.get(1), []) ?? DEFAULT_SETTINGS;
  const bodyWeights = useLiveQuery(() => db.bodyWeight.orderBy('date').toArray(), []);

  const latestWeightKg = useMemo(() => {
    if (bodyWeights && bodyWeights.length > 0) {
      return bodyWeights[bodyWeights.length - 1].weightKg;
    }
    return settings.weightKg ?? 65;
  }, [bodyWeights, settings.weightKg]);

  const navItems = useMemo(() => {
    const base: { id: TabId; label: string; icon: typeof UtensilsCrossed }[] = [
      { id: 'today', label: 'Mess', icon: UtensilsCrossed },
      { id: 'gym', label: 'Gym', icon: Dumbbell },
      { id: 'menu', label: 'Menu', icon: FileSpreadsheet }
    ];
    if (settings.showBloodTab) {
      base.push({ id: 'blood', label: 'Blood', icon: Activity });
    }
    base.push({ id: 'settings', label: 'Settings', icon: SettingsIcon });
    return base;
  }, [settings.showBloodTab]);

  useEffect(() => {
    if (!settings.showBloodTab && tab === 'blood') {
      setTab('today');
    }
  }, [settings.showBloodTab, tab]);

  useEffect(() => {
    let cleanup = () => {};
    (async () => {
      await seedDatabaseIfEmpty();
      const s = (await db.settings.get(1)) ?? DEFAULT_SETTINGS;
      await applyThemeToDocument(s.theme, s.customPrimary, s.customAccent);
      await syncTodayActivityFromHealthConnect();
      await scheduleTodayMealNotifications(s.mealWindows);
      cleanup = registerNotificationTapListener((slot) => {
        setTab('today');
        setFocusMealSlot(slot);
      });
      setReady(true);
    })();
    return () => cleanup();
  }, []);

  useEffect(() => {
    if (ready) {
      applyThemeToDocument(settings.theme, settings.customPrimary, settings.customAccent);
    }
  }, [ready, settings.theme, settings.customPrimary, settings.customAccent]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-sm text-muted">
        Loading HealthyME…
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      {/* Safe-area Top Bar */}
      <header className="safe-top sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-primary shadow-[0_0_12px_var(--color-primary)]" />
            <h1 className="text-sm font-bold tracking-tight">HealthyME</h1>
          </div>
          <span className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 font-mono text-[10px] text-muted tabular-nums">
            {settings.heightLabel} · {latestWeightKg}kg · offline
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-24">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            {tab === 'today' && (
              <TodayDashboard
                settings={settings}
                focusMealSlot={focusMealSlot}
                onClearFocusMeal={() => setFocusMealSlot(null)}
                onOpenMenuImporter={() => setTab('menu')}
                onOpenGym={() => setTab('gym')}
              />
            )}
            {tab === 'gym' && <GymLogger settings={settings} />}
            {tab === 'menu' && (
              <MessMenuImporter settings={settings} onSaved={() => setTab('today')} />
            )}
            {tab === 'blood' && settings.showBloodTab && <BloodTestTracker />}
            {tab === 'settings' && <SettingsView settings={settings} />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Safe-area Bottom Navigation (Blood hidden by default -> Mess | Gym | Menu | Settings) */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md">
        <div
          className={`mx-auto grid max-w-3xl px-2 pt-1.5 pb-1.5 ${
            navItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition active:scale-95 ${
                  active ? 'text-primary' : 'text-muted hover:text-text'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.4 : 1.9} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
