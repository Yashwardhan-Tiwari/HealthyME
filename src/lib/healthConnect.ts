import { Capacitor, registerPlugin } from '@capacitor/core';
import { db } from '../db';
import type { DailyActivity } from '../types';
import { formatDateISO } from './dates';

/**
 * Native Capacitor plugin contract for Android Health Connect.
 * Permissions required in AndroidManifest.xml:
 * - android.permission.health.READ_STEPS
 * - android.permission.health.READ_SLEEP
 */
interface HealthConnectBridgePlugin {
  isAvailable(): Promise<{ available: boolean }>;
  requestPermissions(): Promise<{ granted: boolean }>;
  readTodayActivity(): Promise<{ steps: number; sleepMinutes?: number }>;
}

const HealthConnectBridge = registerPlugin<HealthConnectBridgePlugin>('HealthConnectBridge');

export function isHealthConnectPlatform(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function syncTodayActivityFromHealthConnect(
  date: string = formatDateISO()
): Promise<DailyActivity> {
  if (!isHealthConnectPlatform()) {
    const existing = await db.dailyActivity.where('date').equals(date).first();
    if (existing) return existing;
    return {
      date,
      steps: 0,
      sleepMinutes: undefined,
      source: 'unavailable',
      syncedAt: Date.now()
    };
  }

  try {
    const availability = await HealthConnectBridge.isAvailable();
    if (!availability.available) {
      throw new Error('Health Connect unavailable');
    }
    const perm = await HealthConnectBridge.requestPermissions();
    if (!perm.granted) {
      throw new Error('Health Connect permissions not granted');
    }
    const data = await HealthConnectBridge.readTodayActivity();
    const record: DailyActivity = {
      date,
      steps: Math.max(0, Math.round(data.steps || 0)),
      sleepMinutes:
        typeof data.sleepMinutes === 'number' && data.sleepMinutes > 0
          ? Math.round(data.sleepMinutes)
          : undefined,
      source: 'health_connect',
      syncedAt: Date.now()
    };
    const existing = await db.dailyActivity.where('date').equals(date).first();
    if (existing?.id) {
      await db.dailyActivity.update(existing.id, record);
      return { ...record, id: existing.id };
    }
    const id = await db.dailyActivity.add(record);
    return { ...record, id };
  } catch {
    const existing = await db.dailyActivity.where('date').equals(date).first();
    if (existing) return existing;
    return {
      date,
      steps: 0,
      source: 'unavailable',
      syncedAt: Date.now()
    };
  }
}

export function calculateStepBurnKcal(steps: number, kcalPerStep: number = 0.042): number {
  return Math.round(Math.max(0, steps) * kcalPerStep);
}
