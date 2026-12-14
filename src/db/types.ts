// Core data types for PERFORM. All records are stored locally in IndexedDB.

export type Region = 'upper' | 'lower' | 'core' | 'full';
export type LoadType =
  | 'barbell'
  | 'dumbbell_pair' // weight entered per dumbbell; volume counts both
  | 'single' // one dumbbell / kettlebell / plate
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'assisted' // weight = assistance (kg)
  | 'timed' // hold / interval measured in seconds
  | 'cardio';
export type ExerciseUse = 'strength' | 'conditioning' | 'mobility';

export interface Exercise {
  id: string;
  name: string;
  uses: ExerciseUse[];
  region: Region;
  loadType: LoadType;
  /** substitution groups, e.g. 'deadlift', 'squat-quad', 'posterior' */
  groups: string[];
  /** suggested load increment (kg). For dumbbell_pair this is per dumbbell. */
  increment: number;
  instructions: string;
  cues?: string[];
  caution?: string;
  /** user-supplied demonstration link (e.g. approved by physio/coach) */
  demoUrl?: string;
  defaultRest?: number;
  custom?: boolean;
  archived?: boolean;
}

export interface TemplateExercise {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  rest: number; // seconds
  rirMin: number;
  rirMax: number;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  short: string; // e.g. 'A'
  focus: string;
  exercises: TemplateExercise[];
  amrapId?: string;
  targetMin: number;
  custom?: boolean;
  archived?: boolean;
  updatedAt: number;
}

export type AmrapUnit = 'reps' | 'reps_each' | 'sec' | 'cal';
export interface AmrapItem {
  exerciseId: string;
  target: number;
  unit: AmrapUnit;
}
export interface AmrapTemplate {
  id: string;
  name: string;
  durationSec: number;
  items: AmrapItem[];
  custom?: boolean;
  updatedAt: number;
}

export interface Prescription {
  exerciseId: string;
  sets: number;
  reps?: number;
  holdSec?: number;
  durationSec?: number;
  perSide: boolean;
  note?: string;
}
export interface RoutineBlock {
  name: string;
  targetMin: number;
  items: Prescription[];
}
export interface MobilityRoutine {
  id: string;
  name: string;
  kind: 'rehab' | 'mobility' | 'gentle' | 'custom';
  blocks: RoutineBlock[];
  custom?: boolean;
  updatedAt: number;
}

// ---------- Sessions ----------
export interface SetEntry {
  id: string;
  weight: number | null; // kg (per dumbbell for dumbbell_pair; assistance for assisted)
  reps: number | null;
  seconds?: number | null;
  rir?: number | null;
  rpe?: number | null;
  done: boolean;
  warmup: boolean;
  note?: string;
  completedAt?: number;
  pb?: string[]; // PB kinds achieved on this set
}

export interface LowerSetup {
  depth?: string;
  boxHeightCm?: number | null;
  startHeightCm?: number | null;
  romRestriction?: string;
  resistanceNote?: string;
}

export interface Suggestion {
  kind: 'load' | 'reps' | 'hold' | 'deload' | 'none';
  message: string;
  suggestedWeight?: number;
  status?: 'pending' | 'accepted' | 'modified' | 'rejected';
}

export interface SessionExercise {
  uid: string;
  exerciseId: string;
  name: string; // snapshot
  loadType: LoadType; // snapshot
  region: Region; // snapshot
  target: TemplateExercise;
  sets: SetEntry[];
  notes?: string;
  setup?: LowerSetup;
  kneeDiscomfort?: number | null; // 0-10 during exercise
  techniqueFlag?: boolean; // true = form broke down
  substitutedFrom?: string; // original exerciseId
  suggestion?: Suggestion;
}

export interface RestTimer {
  endsAt: number | null; // epoch ms when running
  remainingMs: number | null; // set when paused
  durationMs: number;
}

export interface Workout {
  id: string;
  templateId: string;
  name: string;
  dateKey: string; // local YYYY-MM-DD
  startedAt: number;
  endedAt?: number;
  status: 'active' | 'completed';
  exercises: SessionExercise[];
  notes?: string;
  blockId?: string;
  blockWeek?: number;
  rest?: RestTimer | null;
  amrapId?: string; // linked AMRAP session id
  updatedAt: number;
}

export interface AmrapEvent {
  item: number;
  atMs: number; // elapsed ms when completed
}
export interface AmrapSession {
  id: string;
  templateId: string;
  name: string;
  signature: string; // for comparable sessions
  dateKey: string;
  startedAt: number;
  endedAt?: number;
  status: 'ready' | 'running' | 'paused' | 'finished' | 'completed';
  durationSec: number;
  items: (AmrapItem & { name: string; resistance?: string })[];
  runningSince: number | null;
  accumulatedMs: number;
  events: AmrapEvent[];
  rounds: number;
  partial: number;
  avgHr?: number | null;
  maxHr?: number | null;
  rpe?: number | null;
  notes?: string;
  workoutId?: string;
  updatedAt: number;
}

export interface MobilityItemState {
  exerciseId: string;
  name: string;
  block: string;
  presc: Prescription;
  done: boolean;
  skipped?: boolean;
  substitutedFrom?: string;
}
export interface MobilitySession {
  id: string;
  routineId: string;
  name: string;
  kind: MobilityRoutine['kind'];
  dateKey: string;
  startedAt: number;
  endedAt?: number;
  status: 'active' | 'completed';
  items: MobilityItemState[];
  notes?: string;
  updatedAt: number;
}

export interface CardioSession {
  id: string;
  activity: string;
  dateKey: string;
  startedAt: number;
  durationMin: number;
  avgHr?: number | null;
  maxHr?: number | null;
  distanceKm?: number | null;
  avgPower?: number | null;
  rpe?: number | null;
  kneeDiscomfort?: number | null;
  notes?: string;
  updatedAt: number;
}

export type Swelling = 'none' | 'mild' | 'moderate' | 'significant';
export interface KneeSide {
  pain: number | null;
  stiffness: number | null;
  swelling: Swelling;
  clicking: boolean;
  locking: boolean;
  givingWay: boolean;
  flexionDeg?: number | null;
  fullExtension: boolean | null; // null = not assessed
}
export type KneeContext = 'pre' | 'post' | 'evening' | 'morning' | 'adhoc';
export interface KneeLog {
  id: string;
  at: number;
  dateKey: string;
  context: KneeContext;
  workoutId?: string;
  left: KneeSide;
  right: KneeSide;
  general?: number | null;
  notes?: string;
}

export interface Readiness {
  id: string;
  dateKey: string;
  at: number;
  sleepHours: number;
  sleepQuality: number; // 1-5
  energy: number; // 1-5
  soreness: number; // 1-5 (5 = very sore)
  stress: number; // 1-5 (5 = very stressed)
  motivation: number; // 1-5
  kneeLeft: number; // 1-5 (5 = feels great)
  kneeRight: number;
  score: number;
}

export interface BodyMetric {
  id: string;
  dateKey: string;
  at: number;
  weight?: number | null;
  bodyFat?: number | null;
  waist?: number | null;
  chest?: number | null;
  arm?: number | null;
  thigh?: number | null;
  notes?: string;
}

export interface Photo {
  id: string;
  dateKey: string;
  at: number;
  blob: Blob;
  note?: string;
}

export interface TrainingBlock {
  id: string;
  startDate: string; // dateKey (Monday-aligned recommended)
  deloadWeek: number; // default 8; can be moved forward
  length: number; // 8
  endedAt?: string;
  name: string;
}

export type DayPlan = string; // template id | 'zone2' | 'rest'
export interface DaySchedule {
  day: DayPlan;
  evening: string | null; // mobility routine id
}

export interface Profile {
  name: string;
  dob?: string;
  heightCm?: number | null;
  goals: string[];
  considerations: string[];
  notes?: string;
  physioNotes?: string;
}

export interface Settings {
  id: 'main';
  profile: Profile;
  theme: 'dark' | 'light';
  sound: boolean;
  vibration: boolean;
  schedule: Record<number, DaySchedule>; // 0=Sun..6=Sat
  hrZone2Min: number | null;
  hrZone2Max: number | null;
  zone2TargetMin: number;
  zone2WeeklyTargetMin: number;
  eveningReminderTime: string; // HH:MM
  remindersOn: boolean;
  onboarded: boolean;
  seedVersion: number;
  updatedAt: number;
}

export interface ScheduleOverride {
  dateKey: string;
  plan: DaySchedule;
}

export interface KV {
  key: string;
  value: unknown;
}
