import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { MealSlot, MessDishItem, Weekday } from '../types';

// Configure on-device worker (100% offline, zero CDN)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export async function extractTextFromPdfFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let lastY: number | null = null;
    let currentLine = '';

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = item.str.trim();
      if (!str) continue;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : 0;
      if (lastY !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = str;
      } else {
        currentLine = currentLine ? `${currentLine} ${str}` : str;
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pageTexts.push(lines.join('\n'));
  }

  return pageTexts.join('\n');
}

export interface ParsedBloodRow {
  tempId: string;
  markerName: string;
  value: number;
  unit: string;
  refRangeText: string;
  refMin?: number;
  refMax?: number;
  selected: boolean;
}

const BLOOD_BLACKLIST = [
  'patient',
  'report',
  'date',
  'age',
  'gender',
  'sex',
  'sample',
  'page',
  'referred',
  'laboratory',
  'lab id',
  'phone',
  'address',
  'doctor',
  'hospital',
  'result',
  'reference',
  'method',
  'unit'
];

function parseRefRange(refText: string): { refMin?: number; refMax?: number } {
  const dashMatch = refText.match(/(\d+(?:\.\d+)?)\s*[-–—to]+\s*(\d+(?:\.\d+)?)/i);
  if (dashMatch) {
    return { refMin: Number(dashMatch[1]), refMax: Number(dashMatch[2]) };
  }
  const lessMatch = refText.match(/<\s*(\d+(?:\.\d+)?)/);
  if (lessMatch) {
    return { refMax: Number(lessMatch[1]) };
  }
  const moreMatch = refText.match(/>\s*(\d+(?:\.\d+)?)/);
  if (moreMatch) {
    return { refMin: Number(moreMatch[1]) };
  }
  return {};
}

/**
 * Schema-less regex parser: [Marker Name] [Value] [Unit] [Ref Range]
 */
export function parseBloodTestText(rawText: string): ParsedBloodRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 3);

  const results: ParsedBloodRow[] = [];
  const seenKeys = new Set<string>();

  const lineRegex =
    /^([A-Za-z][A-Za-z0-9\s/().\-]{1,42}?)\s+(\d+(?:\.\d+)?)\s*([a-zA-Z%µμ/\^0-9.]+)?(?:\s+(.*))?$/;

  for (const line of lines) {
    const match = line.match(lineRegex);
    if (!match) continue;

    const markerName = match[1].replace(/[:\-]+$/, '').trim();
    const lowerName = markerName.toLowerCase();
    if (markerName.length < 2) continue;
    if (BLOOD_BLACKLIST.some((bad) => lowerName === bad || lowerName.startsWith(`${bad} `))) {
      continue;
    }

    const value = Number(match[2]);
    if (Number.isNaN(value) || value > 100000) continue;

    const unit = (match[3] || '').trim();
    const refRangeText = (match[4] || '').trim();
    const { refMin, refMax } = parseRefRange(refRangeText);

    const key = lowerName.replace(/[^a-z0-9]+/g, '-');
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    results.push({
      tempId: `${key}-${results.length}`,
      markerName,
      value,
      unit: unit || 'units',
      refRangeText,
      refMin,
      refMax,
      selected: true
    });
  }

  return results;
}

export type ParsedMenuTable = Record<Weekday, Record<MealSlot, MessDishItem[]>>;

export function createEmptyMenuTable(): ParsedMenuTable {
  const days: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const table = {} as ParsedMenuTable;
  for (const d of days) {
    table[d] = { breakfast: [], lunch: [], dinner: [], extra: [] };
  }
  return table;
}

const DAY_ALIASES: Record<string, Weekday> = {
  mon: 'mon',
  monday: 'mon',
  tue: 'tue',
  tues: 'tue',
  tuesday: 'tue',
  wed: 'wed',
  wednesday: 'wed',
  thu: 'thu',
  thur: 'thu',
  thurs: 'thu',
  thursday: 'thu',
  fri: 'fri',
  friday: 'fri',
  sat: 'sat',
  saturday: 'sat',
  sun: 'sun',
  sunday: 'sun'
};

const SLOT_ALIASES: Record<string, MealSlot> = {
  breakfast: 'breakfast',
  bf: 'breakfast',
  morning: 'breakfast',
  lunch: 'lunch',
  afternoon: 'lunch',
  snack: 'extra',
  snacks: 'extra',
  extra: 'extra',
  evening: 'extra',
  tea: 'extra',
  dinner: 'dinner',
  night: 'dinner'
};

function estimateMacrosForDish(name: string): {
  defaultServing: number;
  unit: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
} {
  const n = name.toLowerCase();
  if (n.includes('egg curry')) return { defaultServing: 1, unit: 'bowl', kcal: 240, protein: 14, carbs: 10, fat: 16 };
  if (n.includes('egg')) return { defaultServing: 2, unit: 'pc', kcal: 78, protein: 6.5, carbs: 0.5, fat: 5.5 };
  if (n.includes('chicken')) return { defaultServing: 1, unit: 'bowl', kcal: 290, protein: 26, carbs: 8, fat: 17 };
  if (n.includes('fish')) return { defaultServing: 1, unit: 'bowl', kcal: 250, protein: 22, carbs: 7, fat: 15 };
  if (n.includes('paneer')) return { defaultServing: 1, unit: 'bowl', kcal: 270, protein: 15, carbs: 11, fat: 19 };
  if (n.includes('soya')) return { defaultServing: 1, unit: 'bowl', kcal: 240, protein: 24, carbs: 16, fat: 8 };
  if (n.includes('tofu')) return { defaultServing: 1, unit: 'bowl', kcal: 200, protein: 17, carbs: 8, fat: 11 };
  if (n.includes('dal') || n.includes('sambar')) return { defaultServing: 1, unit: 'bowl', kcal: 165, protein: 9, carbs: 25, fat: 3 };
  if (n.includes('rajma') || n.includes('chole') || n.includes('chana')) {
    return { defaultServing: 1, unit: 'bowl', kcal: 215, protein: 11, carbs: 32, fat: 4.5 };
  }
  if (n.includes('roti') || n.includes('chapati')) return { defaultServing: 3, unit: 'pc', kcal: 95, protein: 3, carbs: 18, fat: 1 };
  if (n.includes('paratha')) return { defaultServing: 2, unit: 'pc', kcal: 260, protein: 6, carbs: 36, fat: 10 };
  if (n.includes('biryani')) return { defaultServing: 1, unit: 'plate', kcal: 440, protein: 16, carbs: 60, fat: 14 };
  if (n.includes('rice') || n.includes('pulao')) return { defaultServing: 1, unit: 'bowl', kcal: 220, protein: 4, carbs: 48, fat: 0.5 };
  if (n.includes('idli')) return { defaultServing: 3, unit: 'pc', kcal: 70, protein: 2, carbs: 14, fat: 0.4 };
  if (n.includes('dosa')) return { defaultServing: 2, unit: 'pc', kcal: 165, protein: 4, carbs: 29, fat: 4 };
  if (n.includes('poha') || n.includes('upma')) return { defaultServing: 1, unit: 'plate', kcal: 255, protein: 6, carbs: 44, fat: 6 };
  if (n.includes('curd') || n.includes('raita')) return { defaultServing: 1, unit: 'cup', kcal: 95, protein: 5, carbs: 7, fat: 5 };
  if (n.includes('milk')) return { defaultServing: 1, unit: 'glass', kcal: 150, protein: 8, carbs: 12, fat: 8 };
  if (n.includes('chai') || n.includes('tea')) return { defaultServing: 1, unit: 'cup', kcal: 90, protein: 2, carbs: 13, fat: 3 };
  if (n.includes('salad')) return { defaultServing: 1, unit: 'plate', kcal: 40, protein: 1, carbs: 8, fat: 0 };
  if (n.includes('sabzi') || n.includes('aloo') || n.includes('bhindi') || n.includes('gobhi')) {
    return { defaultServing: 1, unit: 'bowl', kcal: 125, protein: 3, carbs: 15, fat: 6 };
  }
  return { defaultServing: 1, unit: 'serving', kcal: 150, protein: 5, carbs: 22, fat: 4.5 };
}

export function buildDishItem(name: string, idPrefix: string, index: number): MessDishItem {
  const est = estimateMacrosForDish(name);
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  return {
    id: `${idPrefix}-${slug || 'dish'}-${index}`,
    name: name.trim(),
    defaultServing: est.defaultServing,
    unit: est.unit,
    macrosPerServing: {
      kcal: est.kcal,
      protein: est.protein,
      carbs: est.carbs,
      fat: est.fat
    }
  };
}

/**
 * Supports JSON, CSV (`day,slot,dish1;dish2`), and freeform pasted/PDF menu text.
 */
export function parseWeeklyMessMenu(rawInput: string): ParsedMenuTable {
  const trimmed = rawInput.trim();
  const table = createEmptyMenuTable();
  if (!trimmed) return table;

  // 1. JSON format
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        for (const row of parsed) {
          const day = DAY_ALIASES[String(row.weekday || row.day || '').toLowerCase().trim()];
          const slot = SLOT_ALIASES[String(row.slot || row.meal || '').toLowerCase().trim()];
          if (!day || !slot) continue;
          const rawDishes = Array.isArray(row.dishes)
            ? row.dishes
            : String(row.dishes || '')
                .split(/[,;|]/)
                .map((s) => s.trim())
                .filter(Boolean);
          rawDishes.forEach((d: unknown, idx: number) => {
            if (typeof d === 'string') {
              table[day][slot].push(buildDishItem(d, `${day}-${slot}`, idx));
            } else if (d && typeof d === 'object' && 'name' in d) {
              const obj = d as Partial<MessDishItem> & { name: string };
              const fallback = buildDishItem(obj.name, `${day}-${slot}`, idx);
              table[day][slot].push({
                id: obj.id || fallback.id,
                name: obj.name,
                defaultServing: obj.defaultServing ?? fallback.defaultServing,
                unit: obj.unit ?? fallback.unit,
                macrosPerServing: obj.macrosPerServing ?? fallback.macrosPerServing
              });
            }
          });
        }
        return table;
      } else if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          const day = DAY_ALIASES[k.toLowerCase().trim()];
          if (!day || !v || typeof v !== 'object') continue;
          for (const [sk, sv] of Object.entries(v as Record<string, unknown>)) {
            const slot = SLOT_ALIASES[sk.toLowerCase().trim()];
            if (!slot) continue;
            const arr = Array.isArray(sv) ? sv : String(sv || '').split(/[,;|]/);
            arr.forEach((d, idx) => {
              if (typeof d === 'string' && d.trim()) {
                table[day][slot].push(buildDishItem(d, `${day}-${slot}`, idx));
              } else if (d && typeof d === 'object' && 'name' in d) {
                const obj = d as Partial<MessDishItem> & { name: string };
                const fallback = buildDishItem(obj.name, `${day}-${slot}`, idx);
                table[day][slot].push({ ...fallback, ...obj });
              }
            });
          }
        }
        return table;
      }
    } catch {
      // Fall through to CSV/text parser
    }
  }

  // 2. CSV / Freeform line parser
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let currentDay: Weekday | null = null;
  let currentSlot: MealSlot | null = null;

  for (const line of lines) {
    // Check CSV: Monday,Lunch,Rice;Dal;Sabzi
    const csvParts = line.split(/[,|\t]/).map((p) => p.trim());
    if (csvParts.length >= 3) {
      const maybeDay = DAY_ALIASES[csvParts[0].toLowerCase()];
      const maybeSlot = SLOT_ALIASES[csvParts[1].toLowerCase()];
      if (maybeDay && maybeSlot) {
        const dishesStr = csvParts.slice(2).join(',');
        dishesStr
          .split(/[;|+/]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((name, idx) => {
            table[maybeDay][maybeSlot].push(buildDishItem(name, `${maybeDay}-${maybeSlot}`, idx));
          });
        continue;
      }
    }

    // Freeform day heading: "Monday" or "Mon:"
    const dayMatch = line.match(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b[:\s-]*(.*)$/i);
    if (dayMatch) {
      currentDay = DAY_ALIASES[dayMatch[1].toLowerCase()];
      const rest = dayMatch[2].trim();
      if (!rest) continue;
      // Check if rest starts with a meal slot
      const slotInline = rest.match(/^(breakfast|lunch|snacks?|dinner|bf)\b[:\s-]*(.+)$/i);
      if (slotInline && currentDay) {
        currentSlot = SLOT_ALIASES[slotInline[1].toLowerCase()];
        slotInline[2]
          .split(/[,;|+/]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((name, idx) => {
            table[currentDay!][currentSlot!].push(
              buildDishItem(name, `${currentDay}-${currentSlot}`, table[currentDay!][currentSlot!].length + idx)
            );
          });
      }
      continue;
    }

    // Freeform slot line: "Dinner: Roti, Dal, Paneer"
    const slotMatch = line.match(/^(breakfast|lunch|snacks?|dinner|bf|evening)\b[:\s-]*(.*)$/i);
    if (slotMatch && currentDay) {
      currentSlot = SLOT_ALIASES[slotMatch[1].toLowerCase()];
      const items = slotMatch[2]
        .split(/[,;|+/]/)
        .map((s) => s.trim())
        .filter(Boolean);
      items.forEach((name, idx) => {
        table[currentDay!][currentSlot!].push(
          buildDishItem(name, `${currentDay}-${currentSlot}`, table[currentDay!][currentSlot!].length + idx)
        );
      });
      continue;
    }

    // Continuation dish line
    if (currentDay && currentSlot) {
      const items = line
        .split(/[,;|+/]/)
        .map((s) => s.trim())
        .filter((s) => s.length > 1);
      items.forEach((name, idx) => {
        table[currentDay!][currentSlot!].push(
          buildDishItem(name, `${currentDay}-${currentSlot}`, table[currentDay!][currentSlot!].length + idx)
        );
      });
    }
  }

  return table;
}
