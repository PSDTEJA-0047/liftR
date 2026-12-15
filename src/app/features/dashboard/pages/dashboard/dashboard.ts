
import {
  Component,
  computed,
  inject,
  signal,
  OnDestroy
} from '@angular/core';

import { Router, RouterLink } from '@angular/router';
import { Gemini } from '../../../../core/services/gemini';

interface TrainingDay {
  date: Date;
  dayName: string;
  dayShort: string;
  dateNumber: number;
  isToday: boolean;
  workout: string;
  focus: string;
  duration: string;
  exercises: number;
  isRestDay: boolean;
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

      const isRestDay = dayName === this.restDay();
      const workoutDetails = this.getWorkoutDetails(dayName);

      return {
        date,
        dayName,
        dayShort: dayName.slice(0, 3).toUpperCase(),
        dateNumber: date.getDate(),
        isToday: index === 0,

        workout: isRestDay
          ? 'Rest & Recovery'
          : workoutDetails.workout,

        focus: isRestDay
          ? 'Recovery and mobility'
          : workoutDetails.focus,

        duration: isRestDay
          ? 'Rest day'
          : workoutDetails.duration,

        exercises: isRestDay
          ? 0
          : workoutDetails.exercises,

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
    duration: string;
    exercises: number;
  } {

    const workouts: Record<string, {
      workout: string;
      focus: string;
      duration: string;
      exercises: number;
    }> = {

      Monday: {
        workout: 'Heavy Bench Day',
        focus: 'Chest · Shoulders · Triceps',
        duration: '60 min',
        exercises: 5
      },

      Tuesday: {
        workout: 'Heavy Sumo Deadlift',
        focus: 'Back · Biceps',
        duration: '65 min',
        exercises: 5
      },

      Wednesday: {
        workout: 'Heavy Squat Day',
        focus: 'Legs · Core',
        duration: '65 min',
        exercises: 5
      },

      Thursday: {
        workout: 'Bench Variation',
        focus: 'Chest · Back',
        duration: '60 min',
        exercises: 5
      },

      Friday: {
        workout: 'Deadlift Variation',
        focus: 'Shoulders · Arms · Forearms',
        duration: '60 min',
        exercises: 6
      },

      Saturday: {
        workout: 'Squat Variation',
        focus: 'Legs · Forearms · Abs',
        duration: '60 min',
        exercises: 6
      },

      Sunday: {
        workout: 'Recovery Day',
        focus: 'Recovery and mobility',
        duration: 'Rest day',
        exercises: 0
      }
    };

    return workouts[day];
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

    } catch (error) {

      console.error('LIFTR AI error:', error);

      const message = error instanceof Error
        ? error.message
        : 'Unknown error';

      this.aiError.set(`LIFTR AI error: ${message}`);

    } finally {
      this.aiLoading.set(false);
    }
  }

  // ==========================================
  // CREATE WORKOUT PLAN
  // ==========================================

  startWorkoutCreation(): void {

    this.setAiMode('create');

    this.question.set(
      'Help me create a personalised workout plan. Ask me the necessary questions first.'
    );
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
  }
}
