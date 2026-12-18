
import {
  Component,
  computed,
  inject,
  signal,
  OnDestroy
} from '@angular/core';

import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Gemini } from '../../../../core/services/gemini';
import { AuthService } from '../../../../core/services/auth';
import { WorkoutsService } from '../../../../core/services/workouts';
import { ExerciseRemindersService } from '../../../../core/services/exercise-reminders';
import {
  WorkoutSessionsService,
  SaveCompletedSetRequest
} from '../../../../core/services/workout-sessions';
import {
  WorkoutPlan,
  WorkoutDay
} from '../../../../core/workout-plan.model';

interface TrainingDay {
  date: Date;
  dayName: string;
  dayShort: string;
  dateNumber: number;
  isToday: boolean;
  workout: string;
  focus: string;
  mainLift: string;
  exerciseList: string[];
  exercises: number;
  isRestDay: boolean;
}

interface ExercisePrescription {
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  weight: number | null;
}

interface PendingWorkout {
  date: string;
  workout: string;
  focus: string;
  mainLift: string;
  exerciseList: string[];
  isRestDay?: boolean;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface WorkoutSet {
  weight?: number;
  reps: number;
  sets: number;
}

interface CarryForwardCandidate {
  snapshot: PendingWorkout;
  completedSets: Record<string, boolean>;
  weights: Record<number, number>;
  setWeights: Record<string, number>;
  sourceDate: string;
}

interface PendingSetFlow {
  exerciseIndex: number;
  setIndex: number;
  nextSetIndex: number | null;
  shouldRest: boolean;
}

interface LoadDecision {
  exerciseIndex: number;
  nextSetIndex: number;
  currentWeight: number | null;
  suggestedWeight: number | null;
}

interface WorkoutLog {
  date: string;
  exercise: string;
  category: string;
  sets: WorkoutSet[];
  isPr?: boolean;
}

interface ChartPoint {
  label: string;
  value: number;
  height: number;
}
interface ExerciseReminder {
  id?: string;
  exerciseName: string;
  weight: number;
  savedDate: string;
  handled: boolean;
}
type AiMode = 'home' | 'chat' | 'create' | 'analyse' | 'upload';
type PerformanceMetric = 'strength' | 'volume' | 'workouts';
type ChartType = 'line' | 'bar';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class Dashboard implements OnDestroy {

  private readonly router = inject(Router);
  private readonly gemini = inject(Gemini);
  private readonly authService = inject(AuthService);
  private readonly workoutsService = inject(WorkoutsService);
  private readonly workoutSessionsService = inject(WorkoutSessionsService);
  private readonly exerciseRemindersService = inject(ExerciseRemindersService);
  private activeWorkoutSessionId: string | null = null;
  private startingWorkoutSession: Promise<string | null> | null = null;
  private sessionSyncQueue: Promise<void> = Promise.resolve();


  private dateRefreshInterval?: ReturnType<typeof setInterval>;
  private scheduleShiftDays = 0;
  private readonly scheduleShiftStorageKey = 'liftr-schedule-shift-days';
readonly exerciseReminders = signal<ExerciseReminder[]>([]);
readonly reminderWeightInputs = signal<Record<number, number>>({});
  // ==========================================
  // CURRENT DATE AND TIME
  // ==========================================
readonly activeWorkoutPlan = signal<WorkoutPlan | null>(null);

readonly draftWorkoutPlan = signal<WorkoutPlan | null>(null);

readonly planActivationDate = signal<string | null>(null);
  readonly currentDate = signal(new Date());

  readonly timeGreeting = computed(() => {
    const hour = this.currentDate().getHours();

    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 17) return 'Good afternoon';
    if (hour >= 17 && hour < 21) return 'Good evening';

    return 'Good night';
  });

  // ==========================================
  // USER DETAILS
  // ==========================================

  readonly userName = signal('Athlete');
  readonly userEmail = signal('');

  // ==========================================
  // WORKOUT AND REST DAY
  // ==========================================

  readonly restDay = signal('Sunday');
  readonly selectedDayIndex = signal(0);
  readonly profileMenuOpen = signal(false);
  readonly todayWorkoutExpanded = signal(true);
  readonly expandedExerciseIndex = signal<number | null>(0);
  readonly pendingWorkout = signal<PendingWorkout | null>(null);
  readonly carryForwardCandidate = signal<CarryForwardCandidate | null>(null);
  readonly carryForwardPromptOpen = signal(false);
  readonly exerciseWeights = signal<Record<number, number>>({});
  readonly setWeights = signal<Record<string, number>>({});
  readonly completedSets = signal<Record<string, boolean>>({});
  readonly restTimerRemaining = signal(0);
  readonly loadDecision = signal<LoadDecision | null>(null);
  readonly customNextWeight = signal<number | null>(null);
  readonly restPopupOpen = signal(false);
  readonly restTimerFinished = signal(false);
  readonly loadIncrementKg = signal(2.5);
  private pendingSetFlow: PendingSetFlow | null = null;
  private restTimerInterval?: ReturnType<typeof setInterval>;

  readonly restDayOptions = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday'
  ];

  readonly days = signal<TrainingDay[]>(this.buildDays());

  readonly todayWorkout = computed(() => this.days()[0]);

  readonly selectedDay = computed(
    () => this.days()[this.selectedDayIndex()]
  );

  readonly showWorkoutPreview = computed(
    () => this.selectedDayIndex() !== 0
  );

  readonly workoutExercises = computed<ExercisePrescription[]>(() => {
    const names = this.pendingWorkout()?.exerciseList ?? this.todayWorkout().exerciseList;
    const planDay = this.getActivePlanDay(this.todayWorkout().date);
    return names.map((name, index) => {
      const planned = planDay?.exercises?.find(item => item.name === name);
      const defaults = this.getExerciseDefaults(name, index);
      return {
        name,
        sets: Number(planned?.sets) || defaults.sets,
        reps: planned?.reps?.trim() || String(defaults.reps),
        restSeconds: planned?.restSeconds ?? defaults.restSeconds,
        weight: this.exerciseWeights()[index] ?? planned?.weightKg ?? null
      };
    });
  });

  readonly workoutProgress = computed(() => {
    const exercises = this.workoutExercises();
    const total = exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
    const completed = Object.values(this.completedSets()).filter(Boolean).length;
    return { total, completed: Math.min(completed, total), percentage: total ? Math.round(Math.min(completed, total) / total * 100) : 0 };
  });

  readonly estimatedWorkoutMinutes = computed(() =>
    Math.max(15, Math.round(this.workoutExercises().reduce((sum, item) => sum + item.sets * (45 + item.restSeconds), 0) / 60))
  );

  // ==========================================
  // DAILY AI MOTIVATION
  // ==========================================

  readonly dailyMotivation = signal(
    'Your future PR is built by the work you put in today. Let’s go! 🔥'
  );

  readonly motivationLoading = signal(false);

  // ==========================================
  // PERFORMANCE OVERVIEW
  // ==========================================

  readonly selectedMetric = signal<PerformanceMetric>('strength');
  readonly selectedChartType = signal<ChartType>('line');

  readonly workoutLogs = signal<WorkoutLog[]>([]);

  readonly performanceMetrics = computed(() => {
    const logs = this.workoutLogs();

    const workoutDates = new Set(
      logs.map(log => this.getLocalDateKey(new Date(log.date)))
    );

    const exercises = new Set(
      logs.map(log => log.exercise.trim().toLowerCase())
    );

    const totalVolume = logs.reduce((total, log) => {
      return total + log.sets.reduce((setTotal, set) => {
        return setTotal + ((set.weight ?? 0) * set.reps * set.sets);
      }, 0);
    }, 0);

    const prs = logs.filter(log => log.isPr === true).length;

    return {
      workouts: workoutDates.size,
      volume: totalVolume,
      exercises: exercises.size,
      prs
    };
  });

  readonly performanceTitle = computed(() => {
    const metric = this.selectedMetric();

    if (metric === 'strength') return 'Strength progress';
    if (metric === 'volume') return 'Training volume';

    return 'Workout consistency';
  });

  readonly performanceUnit = computed(() => {
    const metric = this.selectedMetric();

    if (metric === 'strength') return 'kg';
    if (metric === 'volume') return 'kg';
    return 'workouts';
  });

  readonly chartPoints = computed<ChartPoint[]>(() => {
    const logs = this.workoutLogs();
    const metric = this.selectedMetric();

    const today = new Date();
    const points: ChartPoint[] = [];

    for (let index = 6; index >= 0; index--) {
      const date = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - index
      );

      const dateKey = this.getLocalDateKey(date);

      const dayLogs = logs.filter(
        log => this.getLocalDateKey(new Date(log.date)) === dateKey
      );

      let value = 0;

      if (metric === 'strength') {
        value = dayLogs.reduce((highest, log) => {
          const exerciseHighest = log.sets.reduce(
            (max, set) => Math.max(max, set.weight ?? 0),
            0
          );

          return Math.max(highest, exerciseHighest);
        }, 0);
      }

      if (metric === 'volume') {
        value = dayLogs.reduce((total, log) => {
          return total + log.sets.reduce((setTotal, set) => {
            return setTotal + (set.weight ?? 0) * set.reps * set.sets;
          }, 0);
        }, 0);
      }

      if (metric === 'workouts') {
        value = dayLogs.length > 0 ? 1 : 0;
      }

      points.push({
        label: new Intl.DateTimeFormat('en', {
          weekday: 'short'
        }).format(date),
        value,
        height: 0
      });
    }

    const maximum = Math.max(...points.map(point => point.value), 1);

    return points.map(point => ({
      ...point,
      height: Math.max((point.value / maximum) * 100, point.value > 0 ? 5 : 0)
    }));
  });

  readonly chartHasData = computed(
    () => this.chartPoints().some(point => point.value > 0)
  );

  readonly chartPolyline = computed(() => {
    const points = this.chartPoints();
    const max = Math.max(...points.map(point => point.value), 1);

    return points.map((point, index) => {
      const x = points.length === 1
        ? 50
        : (index / (points.length - 1)) * 100;

      const y = 90 - (point.value / max) * 75;

      return `${x},${y}`;
    }).join(' ');
  });

  // ==========================================
  // LIFTR AI STATE
  // ==========================================

  readonly aiOpen = signal(false);
  readonly aiMode = signal<AiMode>('home');
  readonly question = signal('');
  readonly planText = signal('');
  readonly messages = signal<ChatMessage[]>([]);
  readonly aiLoading = signal(false);
  readonly aiError = signal('');
  readonly selectedFile = signal<File | null>(null);

  // ==========================================
  // CONSTRUCTOR
  // ==========================================

  constructor() {

    const currentUser = this.authService.getCurrentUser();

    if (currentUser) {
      const fullName = currentUser.fullName || 'Athlete';
      this.userName.set(fullName.split(' ')[0]);
      this.userEmail.set(currentUser.email || '');
    }

    const savedRestDay = sessionStorage.getItem('liftr-rest-day');

    if (
      savedRestDay &&
      this.restDayOptions.includes(savedRestDay)
    ) {
      this.restDay.set(savedRestDay);
      this.days.set(this.buildDays());
    }

    const savedScheduleShift = Number(localStorage.getItem(this.scheduleShiftStorageKey) ?? '0');
    this.scheduleShiftDays = Number.isInteger(savedScheduleShift) && savedScheduleShift >= 0
      ? savedScheduleShift
      : 0;
    this.days.set(this.buildDays());

    this.loadWorkoutLogs();
    this.loadActiveWorkoutPlan();
    this.restoreWorkoutProgress();
    this.loadExerciseReminders();
    if (!this.carryForwardPromptOpen()) {
      this.persistWorkoutProgress();
    }
    void this.loadDailyMotivation();

    this.dateRefreshInterval = setInterval(() => {

      const now = new Date();
      const previous = this.currentDate();

      const dateChanged =
        now.getDate() !== previous.getDate() ||
        now.getMonth() !== previous.getMonth() ||
        now.getFullYear() !== previous.getFullYear();

      this.currentDate.set(now);

      if (dateChanged) {
        if (this.workoutProgress().percentage < 100) {
          this.carryForwardIfIncomplete(previous);
        } else {
          this.resetWorkoutProgressForNewDay();
        }
        this.days.set(this.buildDays());
        this.selectedDayIndex.set(0);
        void this.loadDailyMotivation();
      }

    }, 60_000);
    
  }

  // ==========================================
  // DATE HELPERS
  // ==========================================

  // ==========================================
  // POSTGRESQL WORKOUT SESSION SYNC
  // ==========================================

  private async restoreWorkoutSessionFromApi(): Promise<void> {
    try {
      const history = await firstValueFrom(
        this.workoutSessionsService.getHistory()
      );

      const logs: WorkoutLog[] = [];
      for (const session of history) {
        const grouped = new Map<string, WorkoutSet[]>();
        for (const set of session.sets ?? []) {
          if (!set.isCompleted) continue;
          const current = grouped.get(set.exerciseName) ?? [];
          current.push({
            weight: set.weightKg ?? undefined,
            reps: set.repsCompleted ?? 0,
            sets: 1
          });
          grouped.set(set.exerciseName, current);
        }

        for (const [exercise, sets] of grouped) {
          logs.push({
            date: `${session.workoutDate}T12:00:00`,
            exercise,
            category: 'LIFTR session',
            sets
          });
        }
      }
      this.workoutLogs.set(logs);
      localStorage.setItem('liftr-workout-logs', JSON.stringify(logs));

      const todayKey = this.getLocalDateKey(this.currentDate());
      const carryDate = this.carryForwardCandidate()?.sourceDate;
      const activeSession = history.find(session =>
        session.status === 'in-progress' &&
        String(session.workoutDate).slice(0, 10) === (carryDate ?? todayKey)
      );
      if (!activeSession) return;

      this.activeWorkoutSessionId = activeSession.id;

      // Keep yesterday's session attached while the athlete decides whether
      // to continue it or start today's workout fresh.
      if (carryDate) return;
      const exerciseList = this.pendingWorkout()?.exerciseList ??
        this.todayWorkout().exerciseList;
      const completed: Record<string, boolean> = {};
      const weights: Record<string, number> = {};
      const exerciseWeights: Record<number, number> = {};

      for (const savedSet of activeSession.sets ?? []) {
        const index = exerciseList.findIndex(name =>
          this.normalizeExerciseName(name) ===
          this.normalizeExerciseName(savedSet.exerciseName)
        );
        if (index < 0) continue;

        const setIndex = Math.max(0, savedSet.setNumber - 1);
        if (savedSet.isCompleted) completed[`${index}-${setIndex}`] = true;
        if (savedSet.weightKg !== null && savedSet.weightKg !== undefined) {
          weights[`${index}-${setIndex}`] = savedSet.weightKg;
          exerciseWeights[index] = savedSet.weightKg;
        }
      }

      this.completedSets.set(completed);
      this.setWeights.set(weights);
      this.exerciseWeights.set(exerciseWeights);
      this.persistWorkoutProgress();
    } catch (error) {
      console.error('Unable to restore workout sessions from the API:', error);
    }
  }

  private async ensureWorkoutSession(): Promise<string | null> {
    if (this.activeWorkoutSessionId) return this.activeWorkoutSessionId;
    if (this.startingWorkoutSession) return this.startingWorkoutSession;

    this.startingWorkoutSession = (async () => {
      const plan = this.activeWorkoutPlan() as
        (WorkoutPlan & { id?: string }) | null;
      const workoutName = this.pendingWorkout()?.workout ??
        this.todayWorkout().workout;
      const workoutDate = this.pendingWorkout()?.date ??
        this.getLocalDateKey(this.currentDate());

      const session = await firstValueFrom(
        this.workoutSessionsService.start({
          workoutName,
          workoutPlanId: plan?.id ?? null,
          workoutDate
        })
      );
      this.activeWorkoutSessionId = session.id;
      return session.id;
    })().catch(error => {
      console.error('Unable to start workout session in PostgreSQL:', error);
      return null;
    }).finally(() => {
      this.startingWorkoutSession = null;
    });

    return this.startingWorkoutSession!;
  }

  private buildSessionSetPayload(): SaveCompletedSetRequest[] {
    const payload: SaveCompletedSetRequest[] = [];
    this.workoutExercises().forEach((exercise, exerciseIndex) => {
      this.getExerciseSets(exerciseIndex).forEach((_, setIndex) => {
        payload.push({
          exerciseName: exercise.name,
          setNumber: setIndex + 1,
          weightKg: this.getSetWeight(exerciseIndex, setIndex),
          repsCompleted: this.getRepCountForLogging(exercise.reps),
          isCompleted: this.isSetComplete(exerciseIndex, setIndex)
        });
      });
    });
    return payload;
  }

  private syncWorkoutSession(): Promise<void> {
    this.sessionSyncQueue = this.sessionSyncQueue.then(async () => {
      const sessionId = await this.ensureWorkoutSession();
      if (!sessionId) return;

      const payload = this.buildSessionSetPayload();
      if (payload.length) {
        await firstValueFrom(
          this.workoutSessionsService.saveSets(sessionId, payload)
        );
      }
    }).catch(error => {
      console.error('Unable to save workout sets to PostgreSQL:', error);
    });
    return this.sessionSyncQueue;
  }

  private async finishWorkoutSession(): Promise<void> {
    await this.syncWorkoutSession();
    const sessionId = this.activeWorkoutSessionId;
    if (!sessionId) return;

    try {
      const payload = this.buildSessionSetPayload();
      if (payload.length) {
        await firstValueFrom(
          this.workoutSessionsService.saveSets(sessionId, payload)
        );
      }
      await firstValueFrom(this.workoutSessionsService.finish(sessionId));
      this.activeWorkoutSessionId = null;
    } catch (error) {
      console.error('Unable to finish workout session in PostgreSQL:', error);
    }
  }

  private getLocalDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  // ==========================================
  // BUILD NEXT 7 DAYS
  // ==========================================

private buildDays(): TrainingDay[] {
  const today = this.currentDate();

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + index
    );

    const dayName = new Intl.DateTimeFormat('en-US', {
      weekday: 'long'
    }).format(date);
    const scheduleDate = new Date(date.getFullYear(), date.getMonth(), date.getDate() - this.scheduleShiftDays);
    const scheduleDayName = new Intl.DateTimeFormat('en-US', {
      weekday: 'long'
    }).format(scheduleDate);

    const activePlanDay = this.getActivePlanDay(date);

    // Use the AI-generated plan when one is active.
    if (activePlanDay) {
      const isRestDay = activePlanDay.dayType === 'rest';

      const exerciseList = activePlanDay.exercises.map(
        exercise => exercise.name
      );

      return {
        date,
        dayName,
        dayShort: dayName.slice(0, 3).toUpperCase(),
        dateNumber: date.getDate(),
        isToday: index === 0,
        workout: activePlanDay.workoutName,
        focus: activePlanDay.muscleGroups.join(' · ') ||
          (isRestDay ? 'Recovery · Mobility · Recharge' : 'Training'),
        mainLift: exerciseList[0] ?? 'No exercises specified',
        exerciseList: isRestDay
          ? ['Easy walk or light activity', 'Gentle mobility work']
          : exerciseList,
        exercises: isRestDay ? 2 : exerciseList.length,
        isRestDay
      };
    }

    // Fallback to the existing default schedule.
    const isRestDay = scheduleDayName === this.restDay();
    const workoutDetails = this.getWorkoutDetails(scheduleDayName);

    const exerciseList = isRestDay
      ? [
          'Easy walk or light activity',
          'Gentle mobility work',
          'Prioritise sleep and recovery'
        ]
      : workoutDetails.exerciseList;

    return {
      date,
      dayName,
      dayShort: dayName.slice(0, 3).toUpperCase(),
      dateNumber: date.getDate(),
      isToday: index === 0,
      workout: isRestDay ? 'Rest & Recovery' : workoutDetails.workout,
      focus: isRestDay
        ? 'Recovery · Mobility · Recharge'
        : workoutDetails.focus,
      mainLift: isRestDay
        ? 'Recovery focus'
        : workoutDetails.mainLift,
      exerciseList,
      exercises: exerciseList.length,
      isRestDay
    };
  });
}
  // ==========================================
  // WORKOUT DETAILS
  // ==========================================

  private getWorkoutDetails(day: string): {
    workout: string;
    focus: string;
    mainLift: string;
    exerciseList: string[];
  } {

    const workouts: Record<string, {
      workout: string;
      focus: string;
      mainLift: string;
      exerciseList: string[];
    }> = {

      Monday: {
        workout: 'Heavy Bench Day',
        focus: 'Chest · Shoulders · Triceps',
        mainLift: 'Competition Bench Press',
        exerciseList: [
          'Competition Bench Press · Main lift',
          'Incline Dumbbell Press',
          'Chest-Supported Row',
          'Lateral Raises',
          'Triceps Pushdown'
        ]
      },

      Tuesday: {
        workout: 'Heavy Sumo Deadlift',
        focus: 'Back · Biceps',
        mainLift: 'Sumo Deadlift',
        exerciseList: [
          'Sumo Deadlift · Main lift',
          'Lat Pulldown',
          'Chest-Supported Row',
          'Seated Cable Row',
          'Barbell Curl'
        ]
      },

      Wednesday: {
        workout: 'Heavy Squat Day',
        focus: 'Legs · Core',
        mainLift: 'Competition Squat',
        exerciseList: [
          'Competition Squat · Main lift',
          'Leg Press',
          'Romanian Deadlift',
          'Leg Curl',
          'Plank'
        ]
      },

      Thursday: {
        workout: 'Bench Variation',
        focus: 'Chest · Back',
        mainLift: 'Paused Bench Press',
        exerciseList: [
          'Paused Bench Press · Main lift',
          'Incline Dumbbell Press',
          'One-Arm Dumbbell Row',
          'Cable Fly',
          'Face Pull'
        ]
      },

      Friday: {
        workout: 'Deadlift Variation',
        focus: 'Shoulders · Arms · Forearms',
        mainLift: 'Romanian Deadlift',
        exerciseList: [
          'Romanian Deadlift · Main lift',
          'Dumbbell Shoulder Press',
          'Lateral Raises',
          'Hammer Curl',
          'Triceps Extension',
          'Wrist Curl'
        ]
      },

      Saturday: {
        workout: 'Squat Variation',
        focus: 'Legs · Forearms · Abs',
        mainLift: 'Paused Squat',
        exerciseList: [
          'Paused Squat · Main lift',
          'Leg Extension',
          'Seated Leg Curl',
          'Standing Calf Raise',
          'Reverse Wrist Curl',
          'Hanging Knee Raise'
        ]
      },

      Sunday: {
        workout: 'Recovery Day',
        focus: 'Recovery · Mobility · Recharge',
        mainLift: 'Recovery focus',
        exerciseList: [
          'Easy walk or light activity',
          'Gentle mobility work',
          'Prioritise sleep and recovery'
        ]
      }
    };

    return workouts[day];
  }

  private getExerciseDefaults(name: string, index: number): { sets: number; reps: number; restSeconds: number } {
    const lower = name.toLowerCase();
    if (/squat|deadlift|bench press|romanian deadlift/.test(lower)) return { sets: 4, reps: 5, restSeconds: 180 };
    if (/plank|hold/.test(lower)) return { sets: 3, reps: 45, restSeconds: 60 };
    if (/raise|curl|pushdown|extension|fly|face pull|pulldown|row|press/.test(lower)) return { sets: 3, reps: 10, restSeconds: 75 };
    return { sets: index === 0 ? 4 : 3, reps: 8, restSeconds: 90 };
  }

  getExerciseSets(index: number): number[] {
    return Array.from({ length: this.workoutExercises()[index]?.sets ?? 0 }, (_, set) => set);
  }

  private setProgressKey(): string {
    return this.pendingWorkout()?.date ?? this.getLocalDateKey(this.currentDate());
  }

  private persistWorkoutProgress(): void {
    localStorage.setItem('liftr-workout-progress', JSON.stringify({
      date: this.setProgressKey(), completedSets: this.completedSets(),
      weights: this.exerciseWeights(),
      setWeights: this.setWeights(),
      snapshot: this.pendingWorkout() ?? {
        date: this.getLocalDateKey(this.days()[0]?.date ?? this.currentDate()), workout: this.todayWorkout().workout,
        focus: this.todayWorkout().focus, mainLift: this.todayWorkout().mainLift,
        exerciseList: this.todayWorkout().exerciseList,
        isRestDay: this.todayWorkout().isRestDay
      }
    }));
  }

  private restoreWorkoutProgress(): void {
    try {
      const raw = localStorage.getItem('liftr-workout-progress');
      if (!raw) return;

      const saved = JSON.parse(raw);
      const todayKey = this.getLocalDateKey(this.currentDate());
      const savedDate = String(saved.date ?? saved.snapshot?.date ?? '');
      const completedSets = saved.completedSets ?? {};
      const weights = saved.weights ?? {};
      const setWeights = saved.setWeights ?? {};
      const hasSavedWork =
        Object.values(completedSets).some(value => value === true) ||
        Object.keys(weights).length > 0 ||
        Object.keys(setWeights).length > 0;
      const previousWasRestDay = saved.snapshot?.isRestDay === true ||
        /rest|recovery/i.test(String(saved.snapshot?.workout ?? ''));

      // Prompt for a missed training day even when the athlete never entered
      // the dashboard or saved a set. Do not carry a scheduled rest day.
      if (savedDate && savedDate < todayKey && saved.snapshot && !previousWasRestDay) {
        this.carryForwardCandidate.set({
          snapshot: saved.snapshot,
          completedSets,
          weights,
          setWeights,
          sourceDate: savedDate
        });
        this.carryForwardPromptOpen.set(true);
        return;
      }

      if (savedDate === todayKey) {
        this.completedSets.set(completedSets);
        this.exerciseWeights.set(weights);
        this.setWeights.set(setWeights);
        if (saved.snapshot?.date === todayKey && saved.snapshot.workout !== this.todayWorkout().workout) {
          this.pendingWorkout.set(saved.snapshot);
        }
      }
    } catch (error) {
      console.warn('Unable to restore workout progress:', error);
    }
  }

  private carryForwardIfIncomplete(previousDate: Date): void {
    if (this.todayWorkout().isRestDay || this.carryForwardPromptOpen()) return;

    const sourceDate = this.getLocalDateKey(previousDate);
    const snapshot = this.pendingWorkout() ?? {
      date: sourceDate,
      workout: this.todayWorkout().workout,
      focus: this.todayWorkout().focus,
      mainLift: this.todayWorkout().mainLift,
      exerciseList: [...this.todayWorkout().exerciseList],
      isRestDay: this.todayWorkout().isRestDay
    };

    this.carryForwardCandidate.set({
      snapshot: { ...snapshot, date: sourceDate },
      completedSets: { ...this.completedSets() },
      weights: { ...this.exerciseWeights() },
      setWeights: { ...this.setWeights() },
      sourceDate
    });
    this.carryForwardPromptOpen.set(true);
  }

  private createRemindersFromMissedWorkout(candidate: CarryForwardCandidate): void {
    const reminders = [...this.exerciseReminders()];
    const savedDate = candidate.sourceDate;

    const missedDate = new Date(`${savedDate}T00:00:00`);
    const missedPlanDay = this.getActivePlanDay(missedDate);

    candidate.snapshot.exerciseList.forEach((exerciseName, exerciseIndex) => {
      const plannedSets = missedPlanDay?.exercises?.find(item =>
        this.normalizeExerciseName(item.name) === this.normalizeExerciseName(exerciseName)
      )?.sets;
      const sets = Number(plannedSets) || this.getExerciseDefaults(exerciseName, exerciseIndex).sets;
      let rememberedWeight: number | null = null;
      let hasUnfinishedSet = false;

      for (let setIndex = 0; setIndex < sets; setIndex++) {
        const key = `${exerciseIndex}-${setIndex}`;
        const completed = candidate.completedSets[key] === true;
        if (!completed) {
          hasUnfinishedSet = true;
          const weight = candidate.setWeights[key] ?? candidate.weights[exerciseIndex];
          if (typeof weight === 'number' && Number.isFinite(weight) && weight > 0) {
            rememberedWeight = weight;
          }
        }
      }

      // Only remind about a load the athlete actually entered or attempted.
      if (!hasUnfinishedSet || rememberedWeight === null) return;

      const normalizedName = this.normalizeExerciseName(exerciseName);
      const reminder: ExerciseReminder = {
        exerciseName: normalizedName,
        weight: rememberedWeight,
        savedDate,
        handled: false
      };

      const existingIndex = reminders.findIndex(item =>
        item.exerciseName === normalizedName && !item.handled
      );
      if (existingIndex >= 0) reminders.splice(existingIndex, 1);
      reminders.push(reminder);
    });

    this.exerciseReminders.set(reminders);
    this.saveExerciseReminders();
  }

  continuePreviousWorkout(): void {
    const candidate = this.carryForwardCandidate();
    if (!candidate) return;

    const todayKey = this.getLocalDateKey(this.currentDate());

    // Move the entire plan forward by one calendar day. The missed workout
    // occupies today, and every later workout/rest day moves forward with it.
    this.scheduleShiftDays += 1;
    localStorage.setItem(this.scheduleShiftStorageKey, String(this.scheduleShiftDays));
    this.days.set(this.buildDays());
    this.selectedDayIndex.set(0);

    this.pendingWorkout.set({ ...candidate.snapshot, date: todayKey });
    this.completedSets.set({ ...candidate.completedSets });
    this.exerciseWeights.set({ ...candidate.weights });
    this.setWeights.set({ ...candidate.setWeights });
    this.carryForwardCandidate.set(null);
    this.carryForwardPromptOpen.set(false);
    this.expandedExerciseIndex.set(0);
    this.persistWorkoutProgress();
  }

  async startTodaysWorkoutFresh(): Promise<void> {
    const missedWorkout = this.carryForwardCandidate();

    if (missedWorkout) {
      this.createRemindersFromMissedWorkout(missedWorkout);

      try {
        // Prefer the already-restored session ID. If restoration has not
        // completed yet, locate the matching unfinished session by date/name.
        let sessionId = this.activeWorkoutSessionId;

        if (!sessionId) {
          const history = await firstValueFrom(
            this.workoutSessionsService.getHistory()
          );
          const matchingSession = history.find(session =>
            session.status === 'in-progress' &&
            String(session.workoutDate).slice(0, 10) === missedWorkout.sourceDate &&
            this.normalizeExerciseName(session.workoutName) ===
              this.normalizeExerciseName(missedWorkout.snapshot.workout)
          );
          sessionId = matchingSession?.id ?? null;
        }

        if (sessionId) {
          await firstValueFrom(this.workoutSessionsService.skip(sessionId));
        }
      } catch (error) {
        // Keep the dashboard usable if the API is temporarily unavailable.
        // The error is visible in the console so it can be diagnosed.
        console.error('Unable to mark the missed workout as skipped:', error);
      }
    }

    this.activeWorkoutSessionId = null;
    this.carryForwardCandidate.set(null);
    this.carryForwardPromptOpen.set(false);
    this.pendingWorkout.set(null);
    this.completedSets.set({});
    this.exerciseWeights.set({});
    this.setWeights.set({});
    this.pendingSetFlow = null;
    this.loadDecision.set(null);
    this.restPopupOpen.set(false);
    if (this.restTimerInterval) clearInterval(this.restTimerInterval);
    this.restTimerInterval = undefined;
    localStorage.removeItem('liftr-workout-progress');
    this.persistWorkoutProgress();
  }

  private resetWorkoutProgressForNewDay(): void {
    this.activeWorkoutSessionId = null;
    this.pendingWorkout.set(null);
    this.completedSets.set({});
    this.exerciseWeights.set({});
    this.setWeights.set({});
    this.carryForwardCandidate.set(null);
    this.carryForwardPromptOpen.set(false);
    this.pendingSetFlow = null;
    localStorage.removeItem('liftr-workout-progress');
    this.persistWorkoutProgress();
  }

  isSetComplete(exerciseIndex: number, setIndex: number): boolean {
    return !!this.completedSets()[`${exerciseIndex}-${setIndex}`];
  }

  getSetWeight(exerciseIndex: number, setIndex: number): number | null {
    const key = `${exerciseIndex}-${setIndex}`;
    return this.setWeights()[key] ?? this.exerciseWeights()[exerciseIndex] ?? this.workoutExercises()[exerciseIndex]?.weight ?? null;
  }

  isExerciseComplete(exerciseIndex: number): boolean {
    const count = this.workoutExercises()[exerciseIndex]?.sets ?? 0;
    return count > 0 && this.getExerciseSets(exerciseIndex)
      .every((_, setIndex) => this.isSetComplete(exerciseIndex, setIndex));
  }

  toggleSetComplete(exerciseIndex: number, setIndex: number): void {
    if (this.isSetComplete(exerciseIndex, setIndex) || this.hasWorkoutPopupOpen()) return;

    const exercise = this.workoutExercises()[exerciseIndex];
    if (!exercise) return;

    this.completedSets.update(current => ({
      ...current,
      [`${exerciseIndex}-${setIndex}`]: true
    }));

    const nextSetIndex = setIndex + 1 < exercise.sets ? setIndex + 1 : null;
    this.pendingSetFlow = {
      exerciseIndex,
      setIndex,
      nextSetIndex,
      // Rest after every completed set, including plans with 5+ sets.
      shouldRest: true
    };

    this.persistWorkoutProgress();
    void this.syncWorkoutSession();

    // Keep the interaction quiet: only ask about load when another set follows.
    if (nextSetIndex !== null) {
      const progression = this.activeWorkoutPlan()?.progression;

      if (progression?.enabled === false) {
        this.startRestTimer(exercise.restSeconds);
        return;
      }

      const currentWeight = this.getSetWeight(exerciseIndex, setIndex);
      const exerciseName = exercise.name.toLowerCase();
      const increment = /squat|deadlift|leg press|hip thrust/.test(exerciseName)
        ? progression?.lowerBodyIncrementKg ?? 2.5
        : /curl|raise|fly|pushdown|extension|face pull/.test(exerciseName)
          ? progression?.isolationIncrementKg ?? 1.25
          : progression?.upperBodyIncrementKg ?? 2.5;
      this.loadIncrementKg.set(increment);
      this.customNextWeight.set(currentWeight);
      this.loadDecision.set({
        exerciseIndex,
        nextSetIndex,
        currentWeight,
        suggestedWeight: currentWeight === null
          ? null
          : currentWeight + this.loadIncrementKg()
      });
      return;
    }

    if (this.pendingSetFlow.shouldRest) {
      this.startRestTimer(exercise.restSeconds);
      return;
    }

    if (this.workoutProgress().percentage === 100) this.finishWorkout();
    this.pendingSetFlow = null;
  }

  hasWorkoutPopupOpen(): boolean {
    return this.loadDecision() !== null || this.restPopupOpen();
  }


  chooseNextSetLoad(choice: 'same' | 'increase'): void {
    const decision = this.loadDecision();
    if (!decision || decision.currentWeight === null) return;
    const weight = choice === 'increase'
      ? decision.currentWeight + this.loadIncrementKg()
      : decision.currentWeight;
    this.applyNextSetLoad(decision, weight);
  }

  updateCustomNextWeight(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    if (raw.trim() === '') {
      this.customNextWeight.set(null);
      return;
    }
    const value = Number(raw);
    this.customNextWeight.set(Number.isFinite(value) && value >= 0 ? value : null);
  }

  applyCustomNextSetLoad(): void {
    const decision = this.loadDecision();
    const weight = this.customNextWeight();
    if (!decision || weight === null || !Number.isFinite(weight) || weight < 0) return;
    this.applyNextSetLoad(decision, weight);
  }

  private applyNextSetLoad(decision: LoadDecision, weight: number): void {
    const key = `${decision.exerciseIndex}-${decision.nextSetIndex}`;
    this.setWeights.update(current => ({ ...current, [key]: weight }));
    this.loadDecision.set(null);
    this.persistWorkoutProgress();
    void this.syncWorkoutSession();

    const flow = this.pendingSetFlow;
    if (flow?.shouldRest) {
      this.startRestTimer(this.workoutExercises()[flow.exerciseIndex]?.restSeconds ?? 90);
    } else {
      this.pendingSetFlow = null;
    }
  }
private readonly reminderStorageKey = 'liftr-exercise-reminders';

private normalizeExerciseName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

private saveExerciseReminders(): void {
  const reminders = this.exerciseReminders();

  // Keep a local cache so reminders remain visible if the network is unavailable.
  localStorage.setItem(this.reminderStorageKey, JSON.stringify(reminders));

  // PostgreSQL is the source of truth. Save active reminders and mark dismissed
  // reminders as handled without recreating them.
  for (const reminder of reminders) {
    if (reminder.handled) {
      if (reminder.id) {
        void firstValueFrom(
          this.exerciseRemindersService.handleReminder(reminder.id)
        ).catch(error => {
          console.error('Unable to mark exercise reminder as handled:', error);
        });
      }
      continue;
    }

    void firstValueFrom(
      this.exerciseRemindersService.saveReminder({
        exerciseName: reminder.exerciseName,
        lastWeightKg: reminder.weight,
        lastPerformedDate: reminder.savedDate
      })
    ).then(saved => {
      this.exerciseReminders.update(current =>
        current.map(item =>
          this.normalizeExerciseName(item.exerciseName) ===
            this.normalizeExerciseName(saved.exerciseName)
            ? { ...item, id: saved.id }
            : item
        )
      );
      localStorage.setItem(this.reminderStorageKey, JSON.stringify(this.exerciseReminders()));
    }).catch(error => {
      console.error('Unable to save exercise reminder to PostgreSQL:', error);
    });
  }
}

private async loadExerciseReminders(): Promise<void> {
  // Load the cache first for immediate display and offline fallback.
  try {
    const saved = localStorage.getItem(this.reminderStorageKey);
    this.exerciseReminders.set(
      saved ? JSON.parse(saved) as ExerciseReminder[] : []
    );
  } catch {
    this.exerciseReminders.set([]);
  }

  try {
    let remote = await firstValueFrom(
      this.exerciseRemindersService.getReminders()
    );

    const remoteNames = new Set(
      remote.map(item => this.normalizeExerciseName(item.exerciseName))
    );

    // Migrate active reminders created before PostgreSQL integration.
    for (const cached of this.exerciseReminders()) {
      const name = this.normalizeExerciseName(cached.exerciseName);
      if (cached.handled || remoteNames.has(name)) continue;

      await firstValueFrom(
        this.exerciseRemindersService.saveReminder({
          exerciseName: cached.exerciseName,
          lastWeightKg: cached.weight,
          lastPerformedDate: cached.savedDate
        })
      );
      remoteNames.add(name);
    }

    remote = await firstValueFrom(
      this.exerciseRemindersService.getReminders()
    );

    const reminders: ExerciseReminder[] = remote.map(item => ({
      id: item.id,
      exerciseName: this.normalizeExerciseName(item.exerciseName),
      weight: item.lastWeightKg ?? 0,
      savedDate: item.lastPerformedDate ?? '',
      handled: item.isHandled
    }));

    this.exerciseReminders.set(reminders);
    localStorage.setItem(this.reminderStorageKey, JSON.stringify(reminders));
  } catch (error) {
    // Keep cached reminders usable if the API is temporarily unavailable.
    console.error('Unable to load exercise reminders from PostgreSQL:', error);
  }
}

rememberExercise(exerciseIndex: number): void {
  const exercise = this.workoutExercises()[exerciseIndex];
  if (!exercise) return;

  const weight = this.getSetWeight(
    exerciseIndex,
    exercise.sets - 1
  );

  if (weight === null || weight === undefined || weight <= 0) {
    return;
  }

  const name = this.normalizeExerciseName(exercise.name);

  const reminder: ExerciseReminder = {
    exerciseName: name,
    weight,
    savedDate: this.getLocalDateKey(this.currentDate()),
    handled: false
  };

  this.exerciseReminders.update(current => [
    ...current.filter(item => item.exerciseName !== name),
    reminder
  ]);

  this.saveExerciseReminders();
}

getExerciseReminder(exerciseName: string): ExerciseReminder | null {
  const name = this.normalizeExerciseName(exerciseName);
  const today = this.getLocalDateKey(this.currentDate());

  return this.exerciseReminders().find(item =>
    item.exerciseName === name &&
    item.savedDate < today &&
    !item.handled
  ) ?? null;
}

repeatPreviousWeight(exerciseIndex: number): void {
  const exercise = this.workoutExercises()[exerciseIndex];
  if (!exercise) return;

  const reminder = this.getExerciseReminder(exercise.name);
  if (!reminder) return;

  this.exerciseWeights.update(current => ({
    ...current,
    [exerciseIndex]: reminder.weight
  }));

  this.dismissExerciseReminder(exercise.name);
  this.persistWorkoutProgress();
  void this.syncWorkoutSession();
}

changeReminderWeight(exerciseIndex: number): void {
  const exercise = this.workoutExercises()[exerciseIndex];
  if (!exercise) return;

  const weight = this.reminderWeightInputs()[exerciseIndex];

  if (!Number.isFinite(weight) || weight <= 0) return;

  this.exerciseWeights.update(current => ({
    ...current,
    [exerciseIndex]: weight
  }));

  this.dismissExerciseReminder(exercise.name);
  this.persistWorkoutProgress();
  void this.syncWorkoutSession();
}

updateReminderWeight(exerciseIndex: number, event: Event): void {
  const value = Number((event.target as HTMLInputElement).value);

  this.reminderWeightInputs.update(current => ({
    ...current,
    [exerciseIndex]: value
  }));
}

dismissExerciseReminder(exerciseName: string): void {
  const name = this.normalizeExerciseName(exerciseName);

  this.exerciseReminders.update(current =>
    current.map(item =>
      item.exerciseName === name
        ? { ...item, handled: true }
        : item
    )
  );

  this.saveExerciseReminders();
}
  updateExerciseWeight(index: number, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    if (raw.trim() === '') {
      this.exerciseWeights.update(current => {
        const next = { ...current };
        delete next[index];
        return next;
      });
    } else {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) return;
      this.exerciseWeights.update(current => ({ ...current, [index]: value }));
    }
    this.persistWorkoutProgress();
    void this.syncWorkoutSession();
  }

  toggleExerciseDetails(index: number): void {
    this.expandedExerciseIndex.update(current => current === index ? null : index);
  }

  startRestTimer(seconds: number): void {
    if (this.restTimerInterval) clearInterval(this.restTimerInterval);
    this.restTimerFinished.set(false);
    this.restPopupOpen.set(true);
    this.restTimerRemaining.set(Math.max(1, seconds));
    this.restTimerInterval = setInterval(() => {
      const next = this.restTimerRemaining() - 1;
      if (next <= 0) {
        this.restTimerRemaining.set(0);
        this.restTimerFinished.set(true);
        if (this.restTimerInterval) clearInterval(this.restTimerInterval);
        this.restTimerInterval = undefined;
      } else {
        this.restTimerRemaining.set(next);
      }
    }, 1000);
  }

  closeRestPopup(): void {
    if (this.restTimerInterval) clearInterval(this.restTimerInterval);
    this.restTimerInterval = undefined;
    this.restPopupOpen.set(false);
    this.restTimerRemaining.set(0);
    this.restTimerFinished.set(false);
    this.pendingSetFlow = null;
    if (this.workoutProgress().percentage === 100) this.finishWorkout();
  }

  stopRestTimer(): void {
    if (this.restTimerInterval) clearInterval(this.restTimerInterval);
    this.restTimerInterval = undefined;
    this.restTimerRemaining.set(0);
    this.restTimerFinished.set(true);
  }

  private getRepCountForLogging(reps: string): number {
    const matches = reps.match(/\d+/g);
    return matches?.length ? Number(matches[matches.length - 1]) : 0;
  }

  private async finishWorkout(): Promise<void> {
    const date = new Date().toISOString();
    const workoutName = this.pendingWorkout()?.workout ?? this.todayWorkout().workout;
    const existing = this.workoutLogs();
    const alreadyLogged = existing.some(log =>
      log.category === 'LIFTR session' &&
      this.getLocalDateKey(new Date(log.date)) === this.getLocalDateKey(new Date())
    );

    if (!alreadyLogged) {
      const newLogs: WorkoutLog[] = this.workoutExercises().map((exercise, exerciseIndex) => {
        const sets: WorkoutSet[] = this.getExerciseSets(exerciseIndex)
          .map((_, setIndex) => ({ setIndex, complete: this.isSetComplete(exerciseIndex, setIndex) }))
          .filter(item => item.complete)
          .map(item => ({
            weight: this.getSetWeight(exerciseIndex, item.setIndex) ?? undefined,
            reps: this.getRepCountForLogging(exercise.reps),
            sets: 1
          }));
        return { date, exercise: exercise.name, category: 'LIFTR session', sets };
      }).filter(log => log.sets.length > 0);

      this.workoutLogs.set([...existing, ...newLogs]);
      localStorage.setItem('liftr-workout-logs', JSON.stringify(this.workoutLogs()));
    }

    await this.finishWorkoutSession();

    this.pendingWorkout.set(null);
    localStorage.removeItem('liftr-workout-progress');
    this.pendingSetFlow = null;
  }


  formatRestTimer(seconds: number): string {
    return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  }

  toggleTodayWorkout(): void {
    this.todayWorkoutExpanded.update(expanded => !expanded);
  }

  // ==========================================
  // PERFORMANCE METHODS
  // ==========================================

  private loadWorkoutLogs(): void {
    try {
      const savedLogs = localStorage.getItem('liftr-workout-logs');

      if (!savedLogs) {
        this.workoutLogs.set([]);
        return;
      }

      const parsed = JSON.parse(savedLogs);

      if (Array.isArray(parsed)) {
        this.workoutLogs.set(parsed);
      } else {
        this.workoutLogs.set([]);
      }

    } catch (error) {
      console.error('Unable to load workout history:', error);
      this.workoutLogs.set([]);
    }
  }

  selectMetric(metric: PerformanceMetric): void {
    this.selectedMetric.set(metric);
  }

  selectChartType(type: ChartType): void {
    this.selectedChartType.set(type);
  }

  formatMetric(value: number): string {
    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 0
    }).format(value);
  }


  // ==========================================
  // DAILY AI MOTIVATION
  // ==========================================

  async loadDailyMotivation(): Promise<void> {

    const today = this.getLocalDateKey(new Date());
    const storageKey = `liftr-daily-motivation-${today}`;

    const savedQuote = localStorage.getItem(storageKey);

    if (savedQuote) {
      this.dailyMotivation.set(savedQuote);
      return;
    }

    this.motivationLoading.set(true);

    try {

      const workout = this.todayWorkout();

      const prompt = `
You are LIFTR, a friendly and intelligent fitness coach.

Athlete name: ${this.userName()}
Today's workout: ${workout.workout}
Today's focus: ${workout.focus}
Is today a rest day: ${workout.isRestDay}

Generate ONE original motivational message for this athlete.

Rules:
- Maximum 20 words.
- Make it personal and conversational.
- It can be funny, witty, energetic or encouraging.
- Relate it to today's training or recovery.
- Avoid generic repeated quotes.
- No hashtags.
- Return only the motivational message.
`;

      const response = await this.gemini.askFitnessCoach(prompt, []);

      const quote = response
        .replace(/^["']|["']$/g, '')
        .trim();

      if (!quote) {
        throw new Error('Empty AI motivation response');
      }

      this.dailyMotivation.set(quote);
      localStorage.setItem(storageKey, quote);

    } catch (error) {

      console.error('Daily motivation generation failed:', error);

      this.dailyMotivation.set(
        'Your future PR is built by the work you put in today. Let’s go! 🔥'
      );

    } finally {
      this.motivationLoading.set(false);
    }
  }

  // ==========================================
  // DATE SELECTION
  // ==========================================

  selectDay(index: number): void {
    this.selectedDayIndex.set(index);
  }

  // ==========================================
  // REST DAY CHANGE
  // ==========================================

  onRestDayChange(event: Event): void {

    const value = (event.target as HTMLSelectElement).value;

    if (!this.restDayOptions.includes(value)) {
      return;
    }

    this.restDay.set(value);
    sessionStorage.setItem('liftr-rest-day', value);

    this.days.set(this.buildDays());
    this.selectedDayIndex.set(0);

    void this.loadDailyMotivation();
  }

  // ==========================================
  // PROFILE
  // ==========================================

  toggleProfileMenu(): void {
    this.profileMenuOpen.update(value => !value);
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // ==========================================
  // LIFTR AI METHODS
  // ==========================================

  toggleAiAssistant(): void {
    this.aiOpen.update(value => !value);
    this.aiError.set('');
  }

  closeAiAssistant(): void {
    this.aiOpen.set(false);
  }

  setAiMode(mode: AiMode): void {
    this.aiMode.set(mode);
    this.aiError.set('');
  }

  onQuestionInput(event: Event): void {
    const input = event.target as HTMLTextAreaElement;
    this.question.set(input.value);
  }

  onPlanInput(event: Event): void {
    const input = event.target as HTMLTextAreaElement;
    this.planText.set(input.value);
  }

  // ==========================================
  // SEND AI MESSAGE
  // ==========================================

 async sendAiMessage(): Promise<void> {
  const userMessage = this.question().trim();

  if (!userMessage || this.aiLoading()) {
    return;
  }

  const previousMessages = this.messages();

  this.messages.update(messages => [
    ...messages,
    {
      role: 'user',
      text: userMessage
    }
  ]);

  this.question.set('');
  this.aiError.set('');
  this.aiLoading.set(true);

  try {
    if (this.aiMode() === 'create') {
      const plan = await this.gemini.createWorkoutPlan(userMessage);

      this.draftWorkoutPlan.set(plan);

      this.messages.update(messages => [
        ...messages,
        {
          role: 'model',
          text: `I've created "${plan.planName}" with ${plan.cycleLength} days. Review the exercises and training structure below before activating it.`
        }
      ]);
    } else {
      const response = await this.gemini.askFitnessCoach(
        userMessage,
        previousMessages
      );

      this.messages.update(messages => [
        ...messages,
        {
          role: 'model',
          text: response
        }
      ]);
    }
  } catch (error) {
    console.error('LIFTR AI error:', error);

    this.aiError.set(
      error instanceof Error
        ? error.message
        : 'Unable to generate a response. Please try again.'
    );
  } finally {
    this.aiLoading.set(false);
  }
}

  // ==========================================
  // CREATE WORKOUT PLAN
  // ==========================================
async activateWorkoutPlan(): Promise<void> {
  const plan = this.draftWorkoutPlan();

  if (!plan || this.aiLoading()) {
    return;
  }

  this.aiLoading.set(true);
  this.aiError.set('');

  try {
    // Save the AI-created plan to PostgreSQL, then activate that saved plan.
    const planToSave: WorkoutPlan = {
      ...plan,
      days: plan.days.map(day => ({
        ...day,
        muscleGroups: day.muscleGroups?.length
          ? day.muscleGroups
          : day.dayType === 'rest'
            ? ['Recovery']
            : ['General']
      }))
    };

    const created = await firstValueFrom(
      this.workoutsService.createPlan(planToSave)
    );

    const activated = await firstValueFrom(
      this.workoutsService.activatePlan(created.id)
    );

    const activationDate = activated.activationDate
      ? this.getLocalDateKey(new Date(activated.activationDate))
      : this.getLocalDateKey(new Date());

    this.activeWorkoutPlan.set(activated);
    this.planActivationDate.set(activationDate);
    this.draftWorkoutPlan.set(null);

    // Keep a compatibility cache for the existing dashboard session logic.
    localStorage.setItem(
      'liftr-active-workout-plan',
      JSON.stringify({
        plan: activated,
        activationDate
      })
    );

    this.days.set(this.buildDays());
    this.selectedDayIndex.set(0);
    this.todayWorkoutExpanded.set(false);

    this.messages.update(messages => [
      ...messages,
      {
        role: 'model',
        text: 'Your workout plan is now active! It has been saved to your account and your dashboard schedule has been updated.'
      }
    ]);

    this.aiMode.set('chat');
  } catch (error) {
    console.error('Unable to save and activate workout plan:', error);
    this.aiError.set(
      'Unable to save your workout plan to your account. Please check your connection and try again.'
    );
  } finally {
    this.aiLoading.set(false);
  }
}

discardDraftWorkoutPlan(): void {
  this.draftWorkoutPlan.set(null);
}
private getActivePlanDay(date: Date): WorkoutDay | null {
  const plan = this.activeWorkoutPlan();
  const activationDate = this.planActivationDate();

  if (!plan || !activationDate || plan.days.length === 0) {
    return null;
  }

  const start = new Date(`${activationDate}T00:00:00`);
  const current = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - this.scheduleShiftDays
  );

  const difference = Math.round(
    (current.getTime() - start.getTime()) / 86400000
  );

  const cycleIndex =
    ((difference % plan.cycleLength) + plan.cycleLength) %
    plan.cycleLength;

  return plan.days[cycleIndex] ?? null;
}
startWorkoutCreation(): void {
  this.setAiMode('create');

  this.messages.set([
    {
      role: 'model',
      text: 'Let’s build your workout plan! Tell me your fitness goal, training experience, available equipment, preferred training days and any other requirements.'
    }
  ]);

  this.question.set('');
  this.draftWorkoutPlan.set(null);
  this.aiError.set('');
}

  // ==========================================
  // ANALYSE WORKOUT PLAN
  // ==========================================

  async analyseWorkout(): Promise<void> {

    const plan = this.planText().trim();

    if (!plan || this.aiLoading()) {
      this.aiError.set('Please paste your workout plan first.');
      return;
    }

    this.aiLoading.set(true);
    this.aiError.set('');

    try {

      const response = await this.gemini.analyseWorkoutPlan(plan);

      this.messages.update(messages => [
        ...messages,
        {
          role: 'user',
          text: 'Please analyse this workout plan:\n' + plan
        },
        {
          role: 'model',
          text: response
        }
      ]);

      this.aiMode.set('chat');
      this.planText.set('');

    } catch (error) {

      console.error('Workout analysis failed:', error);

      this.aiError.set(
        'Unable to analyse this workout plan. Please try again.'
      );

    } finally {
      this.aiLoading.set(false);
    }
  }
private async loadActiveWorkoutPlan(): Promise<void> {
  try {
    // PostgreSQL is the source of truth for the active workout plan.
    const activePlan = await firstValueFrom(
      this.workoutsService.getActivePlan()
    );

    if (
      activePlan &&
      Array.isArray(activePlan.days) &&
      activePlan.days.length > 0 &&
      activePlan.cycleLength === activePlan.days.length
    ) {
      const activationDate = activePlan.activationDate
        ? this.getLocalDateKey(new Date(activePlan.activationDate))
        : this.getLocalDateKey(new Date());

      this.activeWorkoutPlan.set(activePlan);
      this.planActivationDate.set(activationDate);
      this.days.set(this.buildDays());
      if (!this.carryForwardPromptOpen()) this.persistWorkoutProgress();
      await this.restoreWorkoutSessionFromApi();

      localStorage.setItem(
        'liftr-active-workout-plan',
        JSON.stringify({
          plan: activePlan,
          activationDate
        })
      );
    }
  } catch (error) {
    // A 404 means the account has no active plan; don't resurrect a stale cache.
    if (error instanceof HttpErrorResponse && error.status === 404) {
      this.activeWorkoutPlan.set(null);
      this.planActivationDate.set(null);
      localStorage.removeItem('liftr-active-workout-plan');
      this.days.set(this.buildDays());
      if (!this.carryForwardPromptOpen()) this.persistWorkoutProgress();
      await this.restoreWorkoutSessionFromApi();
      return;
    }

    console.error('Unable to load active workout plan from the API:', error);

    // Temporary offline fallback keeps the dashboard usable if the API is down.
    this.loadCachedWorkoutPlan();
  }
}

private loadCachedWorkoutPlan(): void {
  try {
    const savedPlan = localStorage.getItem('liftr-active-workout-plan');
    if (!savedPlan) return;

    const parsed = JSON.parse(savedPlan) as {
      plan: WorkoutPlan;
      activationDate: string;
    };

    if (
      parsed.plan &&
      Array.isArray(parsed.plan.days) &&
      parsed.plan.days.length > 0 &&
      parsed.plan.cycleLength === parsed.plan.days.length
    ) {
      this.activeWorkoutPlan.set(parsed.plan);
      this.planActivationDate.set(parsed.activationDate);
      this.days.set(this.buildDays());
    }
  } catch (error) {
    console.error('Unable to load cached workout plan:', error);
  }
}

  // ==========================================
  // FILE UPLOAD
  // ==========================================

  onFileSelected(event: Event): void {

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    this.selectedFile.set(file);
    this.aiError.set('');
  }

  clearSelectedFile(): void {
    this.selectedFile.set(null);
  }

  // ==========================================
  // CLEAR AI CONVERSATION
  // ==========================================

  clearAiConversation(): void {
    this.messages.set([]);
    this.aiError.set('');
  }

  // ==========================================
  // DATE FORMATTING
  // ==========================================

  getFormattedDate(date: Date): string {
    return new Intl.DateTimeFormat('en', {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    }).format(date);
  }

  // ==========================================
  // COMPONENT CLEANUP
  // ==========================================

  ngOnDestroy(): void {
    if (this.dateRefreshInterval) {
      clearInterval(this.dateRefreshInterval);
    }
    this.stopRestTimer();
  }
}
