
import {
  Component,
  computed,
  inject,
  signal,
  OnDestroy
} from '@angular/core';

import { Router, RouterLink } from '@angular/router';
import { Gemini } from '../../../../core/services/gemini';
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
  reps: number;
  restSeconds: number;
  weight: number;
}

interface PendingWorkout {
  date: string;
  workout: string;
  focus: string;
  mainLift: string;
  exerciseList: string[];
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface WorkoutSet {
  weight: number;
  reps: number;
  sets: number;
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

  private dateRefreshInterval?: ReturnType<typeof setInterval>;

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
  readonly exerciseWeights = signal<Record<number, number>>({});
  readonly completedSets = signal<Record<string, boolean>>({});
  readonly restTimerRemaining = signal(0);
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
        reps: Number(planned?.reps) || defaults.reps,
        restSeconds: Number(planned?.restSeconds) || defaults.restSeconds,
        weight: 0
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
        return setTotal + (set.weight * set.reps * set.sets);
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
            (max, set) => Math.max(max, set.weight),
            0
          );

          return Math.max(highest, exerciseHighest);
        }, 0);
      }

      if (metric === 'volume') {
        value = dayLogs.reduce((total, log) => {
          return total + log.sets.reduce((setTotal, set) => {
            return setTotal + set.weight * set.reps * set.sets;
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

    const savedUser = sessionStorage.getItem('liftr-demo-user');

    if (savedUser) {
      try {
        const user = JSON.parse(savedUser);
        const fullName = user.fullName || 'Athlete';

        this.userName.set(fullName.split(' ')[0]);
        this.userEmail.set(user.email || '');

      } catch {
        this.userName.set('Athlete');
        this.userEmail.set('');
      }
    }

    const savedRestDay = sessionStorage.getItem('liftr-rest-day');

    if (
      savedRestDay &&
      this.restDayOptions.includes(savedRestDay)
    ) {
      this.restDay.set(savedRestDay);
      this.days.set(this.buildDays());
    }

    this.loadWorkoutLogs();
    this.loadActiveWorkoutPlan();
    this.restoreWorkoutProgress();
    this.persistWorkoutProgress();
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
          this.carryForwardIfIncomplete();
        } else {
          this.pendingWorkout.set(null);
          this.completedSets.set({});
          this.exerciseWeights.set({});
          localStorage.removeItem('liftr-workout-progress');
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
    const isRestDay = dayName === this.restDay();
    const workoutDetails = this.getWorkoutDetails(dayName);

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
      snapshot: this.pendingWorkout() ?? {
        date: this.getLocalDateKey(this.days()[0]?.date ?? this.currentDate()), workout: this.todayWorkout().workout,
        focus: this.todayWorkout().focus, mainLift: this.todayWorkout().mainLift,
        exerciseList: this.todayWorkout().exerciseList
      }
    }));
  }

  private restoreWorkoutProgress(): void {
    try {
      const raw = localStorage.getItem('liftr-workout-progress');
      if (!raw) return;
      const saved = JSON.parse(raw);
      this.completedSets.set(saved.completedSets ?? {});
      this.exerciseWeights.set(saved.weights ?? {});
      const todayKey = this.getLocalDateKey(this.currentDate());
      const savedSetValues = Object.values(saved.completedSets ?? {});
      if (saved.snapshot?.date && saved.snapshot.date < todayKey && (!savedSetValues.length || savedSetValues.some(value => !value))) {
        this.pendingWorkout.set(saved.snapshot);
      }
    } catch (error) {
      console.warn('Unable to restore workout progress:', error);
    }
  }

  private carryForwardIfIncomplete(): void {
    if (this.workoutProgress().percentage < 100 && !this.todayWorkout().isRestDay) {
      this.pendingWorkout.set({
        date: this.getLocalDateKey(this.days()[0]?.date ?? this.currentDate()), workout: this.todayWorkout().workout,
        focus: this.todayWorkout().focus, mainLift: this.todayWorkout().mainLift,
        exerciseList: [...this.todayWorkout().exerciseList]
      });
      this.persistWorkoutProgress();
    }
  }

  isSetComplete(exerciseIndex: number, setIndex: number): boolean {
    return !!this.completedSets()[`${exerciseIndex}-${setIndex}`];
  }

  isExerciseComplete(exerciseIndex: number): boolean {
    const count = this.workoutExercises()[exerciseIndex]?.sets ?? 0;
    return count > 0 && this.getExerciseSets(exerciseIndex).every((_, setIndex) => this.isSetComplete(exerciseIndex, setIndex));
  }

  toggleSetComplete(exerciseIndex: number, setIndex: number): void {
    const key = `${exerciseIndex}-${setIndex}`;
    this.completedSets.update(current => ({ ...current, [key]: !current[key] }));
    this.persistWorkoutProgress();
    if (this.workoutProgress().percentage === 100) {
      const log = {
        date: new Date().toISOString(),
        exercise: this.pendingWorkout()?.workout ?? this.todayWorkout().workout,
        category: 'Workout',
        sets: [{ weight: 0, reps: this.workoutProgress().total, sets: 1 }]
      };
      const existing = this.workoutLogs();
      if (!existing.some(item => item.exercise === log.exercise && this.getLocalDateKey(new Date(item.date)) === this.getLocalDateKey(new Date()))) {
        this.workoutLogs.set([...existing, log]);
        localStorage.setItem('liftr-workout-logs', JSON.stringify(this.workoutLogs()));
      }
      this.pendingWorkout.set(null);
      localStorage.removeItem('liftr-workout-progress');
    }
  }

  updateExerciseWeight(index: number, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (!Number.isFinite(value) || value < 0) return;
    this.exerciseWeights.update(current => ({ ...current, [index]: value }));
    this.persistWorkoutProgress();
  }

  toggleExerciseDetails(index: number): void {
    this.expandedExerciseIndex.update(current => current === index ? null : index);
  }

  startRestTimer(seconds: number): void {
    this.stopRestTimer();
    this.restTimerRemaining.set(seconds);
    this.restTimerInterval = setInterval(() => {
      const next = this.restTimerRemaining() - 1;
      this.restTimerRemaining.set(Math.max(0, next));
      if (next <= 0) this.stopRestTimer();
    }, 1000);
  }

  stopRestTimer(): void {
    if (this.restTimerInterval) clearInterval(this.restTimerInterval);
    this.restTimerInterval = undefined;
    this.restTimerRemaining.set(0);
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
    sessionStorage.removeItem('liftr-demo-user');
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
activateWorkoutPlan(): void {
  const plan = this.draftWorkoutPlan();

  if (!plan) {
    return;
  }

  const activationDate = this.getLocalDateKey(new Date());

  try {
    localStorage.setItem(
      'liftr-active-workout-plan',
      JSON.stringify({
        plan,
        activationDate
      })
    );

    this.activeWorkoutPlan.set(plan);
    this.planActivationDate.set(activationDate);
    this.draftWorkoutPlan.set(null);

    this.days.set(this.buildDays());
    this.selectedDayIndex.set(0);
    this.todayWorkoutExpanded.set(false);

    this.messages.update(messages => [
      ...messages,
      {
        role: 'model',
        text: 'Your workout plan is now active! Your dashboard schedule has been updated.'
      }
    ]);

    this.aiMode.set('chat');
  } catch (error) {
    console.error('Unable to activate workout plan:', error);
    this.aiError.set('Unable to save your workout plan. Please try again.');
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
    date.getDate()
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
private loadActiveWorkoutPlan(): void {
  try {
    const savedPlan = localStorage.getItem('liftr-active-workout-plan');

    if (!savedPlan) {
      return;
    }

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
    console.error('Unable to load active workout plan:', error);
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
