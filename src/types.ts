export type MealSlot = 'breakfast' | 'lunch' | 'extra' | 'dinner';

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type ThemeId = 'obsidian' | 'daylight' | 'cyber' | 'ember' | 'moss' | 'haunt';

export interface MicronutrientValues {
  calciumMg?: number;    // target ~1000 mg
  ironMg?: number;       // target ~14 mg
  vitaminDIU?: number;   // target ~600 IU
  vitaminB12Mcg?: number;// target ~2.4 mcg
  magnesiumMg?: number;  // target ~400 mg
  zincMg?: number;       // target ~11 mg
  fibreG?: number;       // target ~30 g (dietary indicator)
}

export interface MacroValues {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  micros?: MicronutrientValues;
}

export interface MealWindowConfig {
  slot: MealSlot;
  label: string;
  start: string; // HH:mm
  end: string;   // HH:mm
  finalCheckMinutesAfterEnd: number; // default 90
  notificationsEnabled: boolean;
}

export interface MessDishItem {
  id: string;
  name: string;
  defaultServing: number;
  unit: string;
  macrosPerServing: MacroValues;
}

export interface MessMenuEntry {
  id?: number;
  weekday: Weekday;
  slot: MealSlot;
  dishes: MessDishItem[];
  updatedAt: number;
}

// Monthly mess calendar entry (days 1-31)
export interface MonthlyMessMenuEntry {
  id?: number;
  dayOfMonth: number; // 1..31
  slot: MealSlot;
  dishes: MessDishItem[];
  updatedAt: number;
}

export interface MealDishLog {
  id?: number;
  date: string; // YYYY-MM-DD
  slot: MealSlot;
  dishId: string;
  name: string;
  servings: number;
  unit: string;
  kcalPerServing: number;
  proteinPerServing: number;
  carbsPerServing: number;
  fatPerServing: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  micros?: MicronutrientValues; // total snapshot for logged servings
  source: 'mess' | 'substitution' | 'quick';
  loggedAt: number;
}

export interface DishSubstitution {
  id?: number;
  date: string;
  slot: MealSlot;
  originalDishId: string;
  replacement: MessDishItem;
  createdAt: number;
}

export interface HolidayRange {
  id?: number;
  label: string;
  startDate: string;
  endDate: string;
  createdAt: number;
}

export interface QuickFood {
  id?: number;
  name: string;
  defaultServing: number;
  unit: string;
  macrosPerServing: MacroValues;
  favorite: boolean;
  category: 'protein' | 'carbs' | 'canteen' | 'dairy' | 'other';
  createdAt: number;
}

export interface MuscleGroup {
  id?: number;
  key: string;
  name: string;
  description: string;
  color: string; // hex
  isDefault?: boolean;
}

export interface LibraryExercise {
  id?: number;
  name: string;
  primaryMuscle: string; // MuscleGroup.key
  secondaryMuscles: string[];
  equipment: string;
  defaultIncrementKg: number;
  createdAt: number;
}

export interface ExerciseTemplate {
  id: string;
  name: string;
  primaryMuscle?: string;
  targetSets: number;
  targetReps: number;
  defaultWeightKg: number;
}

export interface WorkoutTemplate {
  id?: number;
  name: string;
  plannedTime: string;
  estimatedBurnKcal: number;
  orderIndex?: number;
  assignedWeekdays?: Weekday[];
  primaryMuscles?: string[];
  exercises: ExerciseTemplate[];
  updatedAt: number;
}

export interface LoggedSet {
  id: string;
  weightKg: number;
  reps: number;
  completed: boolean;
  completedAt?: number;
}

export interface LoggedExercise {
  id: string;
  exerciseId: string;
  name: string;
  primaryMuscle?: string;
  sets: LoggedSet[];
}

export interface WorkoutSession {
  id?: number;
  date: string;
  templateId?: number;
  templateName: string;
  plannedTime?: string;
  actualTime?: string;
  shifted?: boolean;
  status: 'in_progress' | 'completed' | 'rescheduled';
  estimatedBurnKcal: number;
  exercises: LoggedExercise[];
  startedAt: number;
  completedAt?: number;
}

export interface CardioSession {
  id?: number;
  date: string; // YYYY-MM-DD
  type: 'running' | 'walking' | 'cycling' | 'hiit' | 'other';
  label: string;
  time: string; // HH:mm
  distanceKm?: number;
  durationMin: number;
  estimatedBurnKcal: number;
  notes?: string;
  createdAt: number;
}

export interface BodyWeightEntry {
  id?: number;
  date: string;
  weightKg: number;
  note?: string;
  createdAt: number;
}

export interface BloodMarker {
  id?: number;
  key: string;
  name: string;
  unit: string;
  refMin?: number;
  refMax?: number;
  refRangeText?: string;
  higherIsBetter?: boolean;
  createdAt: number;
}

export interface BloodEntry {
  id?: number;
  markerKey: string;
  date: string;
  value: number;
  unit: string;
  refRangeText?: string;
  sourceFile?: string;
  createdAt: number;
}

export interface DailyActivity {
  id?: number;
  date: string;
  steps: number;
  sleepMinutes?: number;
  source: 'health_connect' | 'unavailable';
  syncedAt: number;
}

export interface AppSettings {
  id?: number; // always 1
  heightLabel: string;
  weightKg: number;
  dailyStepGoal: number;
  dailyKcalTarget: number;
  dailyProteinTarget: number;
  plateIncrementKg: number;
  kcalPerStep: number;
  defaultGymPlannedTime: string;
  splitMode?: 'rolling' | 'weekday';
  activeSplitOverrideId?: number;
  activeSplitOverrideDate?: string;
  messMenuMode?: 'weekday' | 'monthly';
  showBloodTab?: boolean;
  heatmapColorMode?: 'theme' | 'custom';
  mealWindows: MealWindowConfig[];
  theme: ThemeId;
  customPrimary?: string;
  customAccent?: string;
  lastSyncSnapshotAt?: number;
}

export interface PersonalOSSyncRecord {
  date: string;
  gymCompleted: boolean;
  gymPlannedTime?: string;
  gymActualTime?: string;
  steps: number;
  caloriesConsumed: number;
  caloriesBurned: number;
  proteinGrams: number;
  weightKg?: number;
}
