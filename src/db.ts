import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  BloodEntry,
  BloodMarker,
  BodyWeightEntry,
  CardioSession,
  DailyActivity,
  DishSubstitution,
  HolidayRange,
  LibraryExercise,
  MealDishLog,
  MealWindowConfig,
  MessDishItem,
  MessMenuEntry,
  MonthlyMessMenuEntry,
  MuscleGroup,
  QuickFood,
  Weekday,
  WorkoutSession,
  WorkoutTemplate
} from './types';
import { formatDateISO } from './lib/dates';

export const DEFAULT_MEAL_WINDOWS: MealWindowConfig[] = [
  {
    slot: 'breakfast',
    label: 'Breakfast',
    start: '07:30',
    end: '09:30',
    finalCheckMinutesAfterEnd: 90,
    notificationsEnabled: true
  },
  {
    slot: 'lunch',
    label: 'Lunch',
    start: '12:30',
    end: '14:30',
    finalCheckMinutesAfterEnd: 90,
    notificationsEnabled: true
  },
  {
    slot: 'dinner',
    label: 'Dinner',
    start: '19:45',
    end: '21:30',
    finalCheckMinutesAfterEnd: 90,
    notificationsEnabled: true
  },
  {
    slot: 'extra',
    label: 'Extra',
    start: '00:00',
    end: '23:59',
    finalCheckMinutesAfterEnd: 0,
    notificationsEnabled: false
  }
];

export const DEFAULT_SETTINGS: AppSettings = {
  id: 1,
  heightLabel: `6'0"`,
  weightKg: 65,
  dailyStepGoal: 5000,
  dailyKcalTarget: 2750,
  dailyProteinTarget: 120,
  plateIncrementKg: 2.5,
  kcalPerStep: 0.042,
  defaultGymPlannedTime: '06:30',
  splitMode: 'rolling',
  messMenuMode: 'weekday',
  showBloodTab: false,
  heatmapColorMode: 'theme',
  mealWindows: DEFAULT_MEAL_WINDOWS,
  theme: 'obsidian'
};

export const DEFAULT_MUSCLE_GROUPS: Omit<MuscleGroup, 'id'>[] = [
  { key: 'chest', name: 'Chest', description: 'Includes Chest + Front Delts', color: '#f43f5e', isDefault: true },
  { key: 'biceps', name: 'Biceps', description: 'Biceps & brachialis', color: '#38bdf8', isDefault: true },
  { key: 'triceps', name: 'Triceps', description: 'All three triceps heads', color: '#a78bfa', isDefault: true },
  { key: 'legs', name: 'Legs', description: 'Entire leg from thighs to calves', color: '#34d399', isDefault: true },
  { key: 'back', name: 'Back', description: 'Includes Traps & lats', color: '#fb923c', isDefault: true },
  { key: 'shoulders', name: 'Shoulders', description: 'Side & rear delts', color: '#facc15', isDefault: true },
  { key: 'core', name: 'Core / Abs', description: 'Abs, obliques & stability', color: '#2dd4bf', isDefault: true },
  { key: 'forearms', name: 'Forearms', description: 'Grip & wrist flexors', color: '#e879f9', isDefault: true }
];

export const DEFAULT_EXERCISES: Omit<LibraryExercise, 'id'>[] = [
  { name: 'Barbell Bench Press', primaryMuscle: 'chest', secondaryMuscles: ['triceps', 'shoulders'], equipment: 'Barbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Incline Dumbbell Press', primaryMuscle: 'chest', secondaryMuscles: ['triceps', 'shoulders'], equipment: 'Dumbbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Cable Chest Fly', primaryMuscle: 'chest', secondaryMuscles: [], equipment: 'Cable', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Push-Ups', primaryMuscle: 'chest', secondaryMuscles: ['triceps', 'core'], equipment: 'Bodyweight', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Rope Triceps Pushdown', primaryMuscle: 'triceps', secondaryMuscles: [], equipment: 'Cable', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Overhead Triceps Ext', primaryMuscle: 'triceps', secondaryMuscles: [], equipment: 'Cable', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'EZ-Bar Skullcrushers', primaryMuscle: 'triceps', secondaryMuscles: [], equipment: 'Barbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Lat Pulldown', primaryMuscle: 'back', secondaryMuscles: ['biceps'], equipment: 'Cable', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Cable Seated Row', primaryMuscle: 'back', secondaryMuscles: ['biceps'], equipment: 'Cable', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Single-Arm DB Row', primaryMuscle: 'back', secondaryMuscles: ['biceps', 'forearms'], equipment: 'Dumbbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Pull-Ups', primaryMuscle: 'back', secondaryMuscles: ['biceps', 'forearms'], equipment: 'Bodyweight', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Barbell Shrugs', primaryMuscle: 'back', secondaryMuscles: ['forearms'], equipment: 'Barbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Barbell Curl', primaryMuscle: 'biceps', secondaryMuscles: ['forearms'], equipment: 'Barbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Hammer Curl', primaryMuscle: 'biceps', secondaryMuscles: ['forearms'], equipment: 'Dumbbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Preacher Curl', primaryMuscle: 'biceps', secondaryMuscles: [], equipment: 'Machine', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Back Squat', primaryMuscle: 'legs', secondaryMuscles: ['core'], equipment: 'Barbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Romanian Deadlift', primaryMuscle: 'legs', secondaryMuscles: ['back', 'forearms'], equipment: 'Barbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Leg Press', primaryMuscle: 'legs', secondaryMuscles: [], equipment: 'Machine', defaultIncrementKg: 5, createdAt: Date.now() },
  { name: 'Seated Leg Curl', primaryMuscle: 'legs', secondaryMuscles: [], equipment: 'Machine', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Calf Raises', primaryMuscle: 'legs', secondaryMuscles: [], equipment: 'Machine', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Overhead Press', primaryMuscle: 'shoulders', secondaryMuscles: ['triceps', 'core'], equipment: 'Barbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Lateral Raises', primaryMuscle: 'shoulders', secondaryMuscles: [], equipment: 'Dumbbell', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Face Pulls', primaryMuscle: 'shoulders', secondaryMuscles: ['back'], equipment: 'Cable', defaultIncrementKg: 2.5, createdAt: Date.now() },
  { name: 'Hanging Leg Raises', primaryMuscle: 'core', secondaryMuscles: ['forearms'], equipment: 'Bodyweight', defaultIncrementKg: 0, createdAt: Date.now() },
  { name: 'Plank', primaryMuscle: 'core', secondaryMuscles: [], equipment: 'Bodyweight', defaultIncrementKg: 0, createdAt: Date.now() },
  { name: 'Wrist Curls', primaryMuscle: 'forearms', secondaryMuscles: [], equipment: 'Dumbbell', defaultIncrementKg: 2.5, createdAt: Date.now() }
];

export class PhysiqueDB extends Dexie {
  messMenu!: Table<MessMenuEntry, number>;
  monthlyMessMenu!: Table<MonthlyMessMenuEntry, number>;
  mealDishLogs!: Table<MealDishLog, number>;
  substitutions!: Table<DishSubstitution, number>;
  holidayRanges!: Table<HolidayRange, number>;
  quickFoods!: Table<QuickFood, number>;
  muscleGroups!: Table<MuscleGroup, number>;
  exerciseLibrary!: Table<LibraryExercise, number>;
  workoutTemplates!: Table<WorkoutTemplate, number>;
  workoutSessions!: Table<WorkoutSession, number>;
  cardioSessions!: Table<CardioSession, number>;
  bodyWeight!: Table<BodyWeightEntry, number>;
  bloodMarkers!: Table<BloodMarker, number>;
  bloodEntries!: Table<BloodEntry, number>;
  dailyActivity!: Table<DailyActivity, number>;
  settings!: Table<AppSettings, number>;

  constructor() {
    super('HostelPhysiqueDB');

    this.version(1).stores({
      messMenu: '++id, &[weekday+slot], weekday, slot',
      mealDishLogs: '++id, date, [date+slot], dishId, source',
      substitutions: '++id, date, [date+slot], originalDishId',
      holidayRanges: '++id, startDate, endDate',
      quickFoods: '++id, name, favorite, category',
      workoutTemplates: '++id, name',
      workoutSessions: '++id, date, status, templateId',
      bodyWeight: '++id, &date',
      bloodMarkers: '++id, &key, name',
      bloodEntries: '++id, markerKey, date, [markerKey+date]',
      dailyActivity: '++id, &date',
      settings: 'id'
    });

    this.version(2)
      .stores({
        messMenu: '++id, &[weekday+slot], weekday, slot',
        monthlyMessMenu: '++id, &[dayOfMonth+slot], dayOfMonth, slot',
        mealDishLogs: '++id, date, [date+slot], dishId, source',
        substitutions: '++id, date, [date+slot], originalDishId',
        holidayRanges: '++id, startDate, endDate',
        quickFoods: '++id, name, favorite, category',
        muscleGroups: '++id, &key, name',
        exerciseLibrary: '++id, name, primaryMuscle',
        workoutTemplates: '++id, name',
        workoutSessions: '++id, date, status, templateId',
        cardioSessions: '++id, date, type',
        bodyWeight: '++id, &date',
        bloodMarkers: '++id, &key, name',
        bloodEntries: '++id, markerKey, date, [markerKey+date]',
        dailyActivity: '++id, &date',
        settings: 'id'
      })
      .upgrade(async (tx) => {
        // Migrate old 'snacks' logs to 'extra'
        await tx
          .table('mealDishLogs')
          .toCollection()
          .modify((log) => {
            if (log.slot === 'snacks') log.slot = 'extra';
          });
        // Migrate settings meal windows & defaults cleanly
        const s = await tx.table('settings').get(1);
        if (s) {
          await tx.table('settings').put({
            ...DEFAULT_SETTINGS,
            ...s,
            weightKg: s.weightKg === 70 ? 65 : s.weightKg ?? 65,
            showBloodTab: s.showBloodTab ?? false,
            messMenuMode: s.messMenuMode ?? 'weekday',
            heatmapColorMode: s.heatmapColorMode ?? 'theme',
            mealWindows: DEFAULT_MEAL_WINDOWS
          });
        }
      });
  }
}

export const db = new PhysiqueDB();

function dish(
  id: string,
  name: string,
  defaultServing: number,
  unit: string,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  micros?: MessDishItem['macrosPerServing']['micros']
): MessDishItem {
  return {
    id,
    name,
    defaultServing,
    unit,
    macrosPerServing: { kcal, protein, carbs, fat, micros }
  };
}

const SAMPLE_WEEK_MENU: Record<Weekday, Record<'breakfast' | 'lunch' | 'dinner', MessDishItem[]>> = {
  mon: {
    breakfast: [
      dish('b-poha', 'Poha', 1, 'plate', 260, 6, 48, 5, { ironMg: 2.1, fibreG: 3.5, magnesiumMg: 38 }),
      dish('b-egg', 'Boiled Eggs', 2, 'pc', 78, 6.5, 0.5, 5.5, { vitaminDIU: 44, vitaminB12Mcg: 0.6, ironMg: 0.9, zincMg: 0.6, calciumMg: 28 }),
      dish('b-milk', 'Milk', 1, 'glass', 150, 8, 12, 8, { calciumMg: 290, vitaminDIU: 100, vitaminB12Mcg: 1.1, magnesiumMg: 28, zincMg: 1.0 })
    ],
    lunch: [
      dish('l-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0, zincMg: 0.7 }),
      dish('l-dal', 'Dal', 1, 'bowl', 165, 9, 25, 3, { ironMg: 2.4, magnesiumMg: 48, zincMg: 1.1, fibreG: 5.5, calciumMg: 32 }),
      dish('l-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8, zincMg: 0.6 }),
      dish('l-sabzi', 'Mix Sabzi', 1, 'bowl', 120, 3, 14, 6, { calciumMg: 48, ironMg: 1.6, magnesiumMg: 30, fibreG: 4.0 }),
      dish('l-curd', 'Curd', 1, 'cup', 95, 5, 7, 5, { calciumMg: 180, vitaminB12Mcg: 0.5, zincMg: 0.8, magnesiumMg: 18 })
    ],
    dinner: [
      dish('d-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8, zincMg: 0.6 }),
      dish('d-paneer', 'Paneer Curry', 1, 'bowl', 280, 15, 10, 20, { calciumMg: 240, vitaminB12Mcg: 0.7, zincMg: 1.8, magnesiumMg: 24 }),
      dish('d-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 }),
      dish('d-dal', 'Dal Tadka', 1, 'bowl', 175, 9, 24, 4.5, { ironMg: 2.4, magnesiumMg: 46, fibreG: 5.2, zincMg: 1.0 })
    ]
  },
  tue: {
    breakfast: [
      dish('b-paratha', 'Aloo Paratha', 2, 'pc', 260, 6, 36, 10, { magnesiumMg: 40, ironMg: 1.5, fibreG: 3.2 }),
      dish('b-curd', 'Curd', 1, 'cup', 95, 5, 7, 5, { calciumMg: 180, vitaminB12Mcg: 0.5, zincMg: 0.8 })
    ],
    lunch: [
      dish('l-rajma', 'Rajma', 1, 'bowl', 210, 11, 32, 4, { ironMg: 3.1, magnesiumMg: 62, zincMg: 1.4, fibreG: 7.5, calciumMg: 52 }),
      dish('l-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 }),
      dish('l-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 }),
      dish('l-salad', 'Salad', 1, 'plate', 40, 1, 8, 0, { fibreG: 2.8, calciumMg: 25 })
    ],
    dinner: [
      dish('d-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 }),
      dish('d-eggcurry', 'Egg Curry', 1, 'bowl', 240, 14, 10, 16, { vitaminDIU: 88, vitaminB12Mcg: 1.1, ironMg: 2.0, zincMg: 1.3 }),
      dish('d-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 }),
      dish('d-dal', 'Dal', 1, 'bowl', 165, 9, 25, 3, { ironMg: 2.4, magnesiumMg: 48, fibreG: 5.5 })
    ]
  },
  wed: {
    breakfast: [
      dish('b-idli', 'Idli', 3, 'pc', 70, 2, 14, 0.4, { fibreG: 1.0, ironMg: 0.4 }),
      dish('b-sambar', 'Sambar', 1, 'bowl', 120, 6, 18, 2, { ironMg: 1.8, magnesiumMg: 36, fibreG: 4.0 }),
      dish('b-milk', 'Milk', 1, 'glass', 150, 8, 12, 8, { calciumMg: 290, vitaminDIU: 100, vitaminB12Mcg: 1.1 })
    ],
    lunch: [
      dish('l-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 }),
      dish('l-dal', 'Dal', 1, 'bowl', 165, 9, 25, 3, { ironMg: 2.4, magnesiumMg: 48, fibreG: 5.5 }),
      dish('l-sabzi', 'Aloo Gobhi', 1, 'bowl', 135, 3, 18, 5.5, { fibreG: 3.5, calciumMg: 34 }),
      dish('l-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 })
    ],
    dinner: [
      dish('d-chicken', 'Chicken Curry', 1, 'bowl', 290, 26, 8, 17, { vitaminB12Mcg: 0.8, zincMg: 2.2, ironMg: 1.4, magnesiumMg: 32 }),
      dish('d-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 }),
      dish('d-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 })
    ]
  },
  thu: {
    breakfast: [
      dish('b-upma', 'Upma', 1, 'plate', 250, 6, 40, 7, { ironMg: 1.2, fibreG: 3.0 }),
      dish('b-banana', 'Banana', 2, 'pc', 105, 1.3, 27, 0.4, { magnesiumMg: 32, fibreG: 3.0 })
    ],
    lunch: [
      dish('l-chole', 'Chole', 1, 'bowl', 230, 11, 34, 5, { ironMg: 3.2, magnesiumMg: 58, zincMg: 1.7, fibreG: 8.0, calciumMg: 58 }),
      dish('l-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 }),
      dish('l-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 }),
      dish('l-curd', 'Raita', 1, 'cup', 90, 4.5, 6, 5, { calciumMg: 165, vitaminB12Mcg: 0.4 })
    ],
    dinner: [
      dish('d-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 }),
      dish('d-fish', 'Fish Curry', 1, 'bowl', 250, 22, 7, 15, { vitaminDIU: 280, vitaminB12Mcg: 2.2, zincMg: 1.2, calciumMg: 68 }),
      dish('d-dal', 'Dal', 1, 'bowl', 165, 9, 25, 3, { ironMg: 2.4, magnesiumMg: 48, fibreG: 5.5 }),
      dish('d-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 })
    ]
  },
  fri: {
    breakfast: [
      dish('b-bread', 'Toast + Butter', 2, 'slice', 140, 3, 16, 7, { fibreG: 1.5, ironMg: 0.9 }),
      dish('b-egg', 'Boiled Eggs', 2, 'pc', 78, 6.5, 0.5, 5.5, { vitaminDIU: 44, vitaminB12Mcg: 0.6, ironMg: 0.9, zincMg: 0.6 }),
      dish('b-milk', 'Milk', 1, 'glass', 150, 8, 12, 8, { calciumMg: 290, vitaminDIU: 100, vitaminB12Mcg: 1.1 })
    ],
    lunch: [
      dish('l-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 }),
      dish('l-dal', 'Dal Makhani', 1, 'bowl', 210, 9, 26, 8, { ironMg: 2.5, magnesiumMg: 50, fibreG: 5.5, calciumMg: 65 }),
      dish('l-sabzi', 'Bhindi Sabzi', 1, 'bowl', 115, 2.5, 11, 6.5, { calciumMg: 60, magnesiumMg: 44, fibreG: 3.8 }),
      dish('l-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 })
    ],
    dinner: [
      dish('d-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 }),
      dish('d-soya', 'Soya Chunk Curry', 1, 'bowl', 240, 24, 16, 8, { ironMg: 4.5, calciumMg: 120, magnesiumMg: 85, zincMg: 2.4, fibreG: 6.5 }),
      dish('d-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 }),
      dish('d-dal', 'Dal', 1, 'bowl', 165, 9, 25, 3, { ironMg: 2.4, magnesiumMg: 48, fibreG: 5.5 })
    ]
  },
  sat: {
    breakfast: [
      dish('b-dosa', 'Dosa', 2, 'pc', 165, 4, 29, 4, { ironMg: 1.0, fibreG: 1.8 }),
      dish('b-sambar', 'Sambar', 1, 'bowl', 120, 6, 18, 2, { ironMg: 1.8, magnesiumMg: 36, fibreG: 4.0 })
    ],
    lunch: [
      dish('l-khichdi', 'Moong Khichdi', 1, 'bowl', 280, 11, 46, 5, { ironMg: 2.6, magnesiumMg: 54, fibreG: 5.0 }),
      dish('l-curd', 'Curd', 1, 'cup', 95, 5, 7, 5, { calciumMg: 180, vitaminB12Mcg: 0.5 }),
      dish('l-sabzi', 'Seasonal Sabzi', 1, 'bowl', 120, 3, 14, 6, { fibreG: 3.5, calciumMg: 40 })
    ],
    dinner: [
      dish('d-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 }),
      dish('d-paneer', 'Kadhai Paneer', 1, 'bowl', 290, 15, 11, 21, { calciumMg: 240, vitaminB12Mcg: 0.7, zincMg: 1.8 }),
      dish('d-rice', 'Jeera Rice', 1, 'bowl', 235, 4, 47, 3.5, { magnesiumMg: 22, fibreG: 1.2 })
    ]
  },
  sun: {
    breakfast: [
      dish('b-chole-bh', 'Puri Bhaji', 1, 'plate', 410, 8, 52, 18, { ironMg: 1.8, fibreG: 3.5 }),
      dish('b-milk', 'Milk', 1, 'glass', 150, 8, 12, 8, { calciumMg: 290, vitaminDIU: 100, vitaminB12Mcg: 1.1 })
    ],
    lunch: [
      dish('l-biryani', 'Veg / Chicken Biryani', 1, 'plate', 460, 18, 62, 15, { ironMg: 2.2, zincMg: 1.9, magnesiumMg: 42, fibreG: 3.5 }),
      dish('l-curd', 'Raita', 1, 'cup', 90, 4.5, 6, 5, { calciumMg: 165, vitaminB12Mcg: 0.4 })
    ],
    dinner: [
      dish('d-roti', 'Roti', 3, 'pc', 95, 3, 18, 1, { ironMg: 1.0, magnesiumMg: 34, fibreG: 2.8 }),
      dish('d-dal', 'Dal', 1, 'bowl', 165, 9, 25, 3, { ironMg: 2.4, magnesiumMg: 48, fibreG: 5.5 }),
      dish('d-sabzi', 'Matar Paneer', 1, 'bowl', 250, 13, 14, 16, { calciumMg: 210, vitaminB12Mcg: 0.6, fibreG: 3.2 }),
      dish('d-rice', 'Rice', 1, 'bowl', 220, 4, 48, 0.5, { magnesiumMg: 20, fibreG: 1.0 })
    ]
  }
};

export async function seedDatabaseIfEmpty(): Promise<void> {
  const existingSettings = await db.settings.get(1);
  if (!existingSettings) {
    await db.settings.put(DEFAULT_SETTINGS);
  }

  const muscleCount = await db.muscleGroups.count();
  if (muscleCount === 0) {
    await db.muscleGroups.bulkAdd(DEFAULT_MUSCLE_GROUPS);
  }

  const exLibCount = await db.exerciseLibrary.count();
  if (exLibCount === 0) {
    await db.exerciseLibrary.bulkAdd(DEFAULT_EXERCISES);
  }

  const menuCount = await db.messMenu.count();
  if (menuCount === 0) {
    const entries: MessMenuEntry[] = [];
    const now = Date.now();
    (Object.keys(SAMPLE_WEEK_MENU) as Weekday[]).forEach((weekday) => {
      (['breakfast', 'lunch', 'dinner'] as const).forEach((slot) => {
        entries.push({
          weekday,
          slot,
          dishes: SAMPLE_WEEK_MENU[weekday][slot],
          updatedAt: now
        });
      });
    });
    await db.messMenu.bulkAdd(entries);
  }

  const quickCount = await db.quickFoods.count();
  if (quickCount === 0) {
    const now = Date.now();
    await db.quickFoods.bulkAdd([
      {
        name: 'Whey Protein (1 scoop)',
        defaultServing: 1,
        unit: 'scoop',
        macrosPerServing: { kcal: 120, protein: 24, carbs: 3, fat: 1.5, micros: { calciumMg: 120, magnesiumMg: 24, zincMg: 0.5, vitaminB12Mcg: 0.8 } },
        favorite: true,
        category: 'protein',
        createdAt: now
      },
      {
        name: 'Boiled Eggs',
        defaultServing: 2,
        unit: 'pc',
        macrosPerServing: { kcal: 78, protein: 6.5, carbs: 0.5, fat: 5.5, micros: { vitaminDIU: 44, vitaminB12Mcg: 0.6, ironMg: 0.9, zincMg: 0.6, calciumMg: 28 } },
        favorite: true,
        category: 'protein',
        createdAt: now
      },
      {
        name: 'Sattu Drink (50g)',
        defaultServing: 1,
        unit: 'glass',
        macrosPerServing: { kcal: 205, protein: 12, carbs: 32, fat: 3, micros: { ironMg: 2.8, magnesiumMg: 72, zincMg: 1.5, calciumMg: 60, fibreG: 6.0 } },
        favorite: true,
        category: 'protein',
        createdAt: now
      },
      {
        name: 'Peanut Butter Bread',
        defaultServing: 2,
        unit: 'slice',
        macrosPerServing: { kcal: 175, protein: 6.5, carbs: 16, fat: 9.5, micros: { magnesiumMg: 42, ironMg: 1.1, zincMg: 0.8, fibreG: 2.5 } },
        favorite: true,
        category: 'carbs',
        createdAt: now
      },
      {
        name: 'Toned Milk',
        defaultServing: 1,
        unit: 'glass',
        macrosPerServing: { kcal: 150, protein: 8, carbs: 12, fat: 8, micros: { calciumMg: 290, vitaminDIU: 100, vitaminB12Mcg: 1.1, magnesiumMg: 28, zincMg: 1.0 } },
        favorite: false,
        category: 'dairy',
        createdAt: now
      },
      {
        name: 'Roasted Chana',
        defaultServing: 1,
        unit: 'cup',
        macrosPerServing: { kcal: 180, protein: 10, carbs: 28, fat: 3, micros: { ironMg: 2.9, magnesiumMg: 65, zincMg: 1.6, fibreG: 6.5 } },
        favorite: false,
        category: 'canteen',
        createdAt: now
      },
      {
        name: 'Banana',
        defaultServing: 1,
        unit: 'pc',
        macrosPerServing: { kcal: 105, protein: 1.3, carbs: 27, fat: 0.4, micros: { magnesiumMg: 32, fibreG: 3.0 } },
        favorite: false,
        category: 'carbs',
        createdAt: now
      }
    ]);
  }

  const tplCount = await db.workoutTemplates.count();
  if (tplCount === 0) {
    const now = Date.now();
    await db.workoutTemplates.bulkAdd([
      {
        name: 'Chest + Triceps',
        plannedTime: '06:30',
        estimatedBurnKcal: 260,
        orderIndex: 0,
        assignedWeekdays: ['mon', 'thu'],
        primaryMuscles: ['chest', 'triceps'],
        updatedAt: now,
        exercises: [
          { id: 'ex-bench', name: 'Barbell Bench Press', primaryMuscle: 'chest', targetSets: 3, targetReps: 8, defaultWeightKg: 50 },
          { id: 'ex-incline', name: 'Incline Dumbbell Press', primaryMuscle: 'chest', targetSets: 3, targetReps: 10, defaultWeightKg: 17.5 },
          { id: 'ex-fly', name: 'Cable Chest Fly', primaryMuscle: 'chest', targetSets: 3, targetReps: 12, defaultWeightKg: 12.5 },
          { id: 'ex-tri', name: 'Rope Triceps Pushdown', primaryMuscle: 'triceps', targetSets: 3, targetReps: 12, defaultWeightKg: 25 },
          { id: 'ex-oh-tri', name: 'Overhead Triceps Ext', primaryMuscle: 'triceps', targetSets: 3, targetReps: 12, defaultWeightKg: 17.5 }
        ]
      },
      {
        name: 'Back + Biceps',
        plannedTime: '06:30',
        estimatedBurnKcal: 270,
        orderIndex: 1,
        assignedWeekdays: ['tue', 'fri'],
        primaryMuscles: ['back', 'biceps'],
        updatedAt: now,
        exercises: [
          { id: 'ex-lat', name: 'Lat Pulldown', primaryMuscle: 'back', targetSets: 3, targetReps: 10, defaultWeightKg: 45 },
          { id: 'ex-row', name: 'Cable Seated Row', primaryMuscle: 'back', targetSets: 3, targetReps: 10, defaultWeightKg: 45 },
          { id: 'ex-db-row', name: 'Single-Arm DB Row', primaryMuscle: 'back', targetSets: 3, targetReps: 10, defaultWeightKg: 20 },
          { id: 'ex-curl', name: 'Barbell Curl', primaryMuscle: 'biceps', targetSets: 3, targetReps: 12, defaultWeightKg: 22.5 },
          { id: 'ex-hammer', name: 'Hammer Curl', primaryMuscle: 'biceps', targetSets: 3, targetReps: 12, defaultWeightKg: 10 }
        ]
      },
      {
        name: 'Legs',
        plannedTime: '06:30',
        estimatedBurnKcal: 320,
        orderIndex: 2,
        assignedWeekdays: ['wed'],
        primaryMuscles: ['legs'],
        updatedAt: now,
        exercises: [
          { id: 'ex-squat', name: 'Back Squat', primaryMuscle: 'legs', targetSets: 3, targetReps: 8, defaultWeightKg: 60 },
          { id: 'ex-rdl', name: 'Romanian Deadlift', primaryMuscle: 'legs', targetSets: 3, targetReps: 10, defaultWeightKg: 55 },
          { id: 'ex-legpress', name: 'Leg Press', primaryMuscle: 'legs', targetSets: 3, targetReps: 12, defaultWeightKg: 90 },
          { id: 'ex-legcurl', name: 'Seated Leg Curl', primaryMuscle: 'legs', targetSets: 3, targetReps: 12, defaultWeightKg: 35 },
          { id: 'ex-calf', name: 'Calf Raises', primaryMuscle: 'legs', targetSets: 3, targetReps: 15, defaultWeightKg: 35 }
        ]
      },
      {
        name: 'Shoulders + Arms',
        plannedTime: '18:00',
        estimatedBurnKcal: 240,
        orderIndex: 3,
        assignedWeekdays: ['sat'],
        primaryMuscles: ['shoulders', 'biceps', 'triceps'],
        updatedAt: now,
        exercises: [
          { id: 'ex-ohp', name: 'Overhead Press', primaryMuscle: 'shoulders', targetSets: 3, targetReps: 8, defaultWeightKg: 30 },
          { id: 'ex-lateral', name: 'Lateral Raises', primaryMuscle: 'shoulders', targetSets: 3, targetReps: 15, defaultWeightKg: 7.5 },
          { id: 'ex-facepull', name: 'Face Pulls', primaryMuscle: 'shoulders', targetSets: 3, targetReps: 15, defaultWeightKg: 20 },
          { id: 'ex-preacher', name: 'Preacher Curl', primaryMuscle: 'biceps', targetSets: 3, targetReps: 12, defaultWeightKg: 20 },
          { id: 'ex-skull', name: 'EZ-Bar Skullcrushers', primaryMuscle: 'triceps', targetSets: 3, targetReps: 12, defaultWeightKg: 20 }
        ]
      }
    ]);
  }

  const bwCount = await db.bodyWeight.count();
  if (bwCount === 0) {
    const today = formatDateISO();
    await db.bodyWeight.put({
      date: today,
      weightKg: 65,
      note: 'Baseline frame',
      createdAt: Date.now()
    });
  }
}
