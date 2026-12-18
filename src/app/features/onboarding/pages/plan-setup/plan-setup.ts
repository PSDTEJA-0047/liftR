
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import {
  WorkoutPlan,
  WorkoutDay
} from '../../../../core/workout-plan.model';
import { environment } from '../../../../environments/environment';
import { WorkoutsService } from '../../../../core/services/workouts';

type PlanMethod = 'upload' | 'ai' | 'manual' | 'template';

interface ExerciseDraft {
  name: string;
  sets: number | null;
  reps: string;
  weight: number | null;
  restSeconds: number | null;
}

interface WorkoutDayDraft {
  dayName: string;
  workoutName: string;
  isRestDay: boolean;
  exercises: ExerciseDraft[];
}

interface ProgressionSettings {
  enabled: boolean;
  method: 'performance-based' | 'weekly';
  upperBodyIncrementKg: number;
  lowerBodyIncrementKg: number;
  isolationIncrementKg: number;
}

@Component({
  selector: 'app-plan-setup',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './plan-setup.html',
  styleUrl: './plan-setup.scss'
})
export class PlanSetup {
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly workoutsService = inject(WorkoutsService);
  private readonly apiUrl = environment.apiUrl;

  private createdPlanId: string | null = null;
  private isActivating = false;

  constructor() {
    void this.loadUserProfile();
  }

  private async loadUserProfile(): Promise<void> {
    try {
      const profile = await firstValueFrom(
        this.http.get<{
          goal?: string | null;
          experienceLevel?: string | null;
        }>(`${this.apiUrl}/api/user/profile`)
      );

      if (profile.goal) this.goal.set(profile.goal);
      if (profile.experienceLevel) this.experience.set(profile.experienceLevel);
    } catch (error) {
      console.error('Unable to load user profile:', error);
    }
  }

  readonly currentStep = signal(1);
  readonly totalSteps = 4;

  readonly selectedMethod = signal<PlanMethod | null>(null);

  readonly goal = signal('Build muscle');
  readonly experience = signal('Intermediate');
  readonly trainingDays = signal(6);
  readonly equipment = signal('Full gym');

  // Progressive overload preferences saved with the activated plan.
  readonly progressionEnabled = signal(true);
  readonly progressionMethod = signal<'performance-based' | 'weekly'>('performance-based');
  readonly upperBodyIncrementKg = signal(2.5);
  readonly lowerBodyIncrementKg = signal(2.5);
  readonly isolationIncrementKg = signal(1.25);

  readonly planName = signal('My Training Plan');
  readonly aiRequest = signal('');

  readonly selectedFile = signal<File | null>(null);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  readonly progress = computed(
    () => (this.currentStep() / this.totalSteps) * 100
  );

  readonly methods = [
    {
      id: 'upload' as const,
      title: 'I have a workout plan',
      description: 'Bring your existing programme into LIFTR.',
      message: 'Already have a master plan? Look at you, coming prepared.'
    },
    {
      id: 'ai' as const,
      title: 'Create with AI',
      description: 'Build a programme around your goals.',
      message: 'No plan? No panic. Let’s put those muscles on a mission.'
    },
    {
      id: 'manual' as const,
      title: 'Create manually',
      description: 'Build your own programme exercise by exercise.',
      message: 'The coach is in the building. Your programme, your rules.'
    },
    {
      id: 'template' as const,
      title: 'Choose a template',
      description: 'Start with a structured training split.',
      message: 'Why start from zero when you can start strong?'
    }
  ];

  readonly days = signal<WorkoutDayDraft[]>([
    {
      dayName: 'Monday',
      workoutName: 'Push Day',
      isRestDay: false,
      exercises: [
        {
          name: 'Bench Press',
          sets: 4,
          reps: '6-8',
          weight: null,
          restSeconds: 180
        },
        {
          name: 'Incline Dumbbell Press',
          sets: 3,
          reps: '8-12',
          weight: null,
          restSeconds: 120
        }
      ]
    },
    {
      dayName: 'Tuesday',
      workoutName: 'Pull Day',
      isRestDay: false,
      exercises: [
        {
          name: 'Barbell Row',
          sets: 4,
          reps: '8-10',
          weight: null,
          restSeconds: 120
        }
      ]
    },
    {
      dayName: 'Wednesday',
      workoutName: 'Leg Day',
      isRestDay: false,
      exercises: [
        {
          name: 'Squat',
          sets: 4,
          reps: '5-8',
          weight: null,
          restSeconds: 180
        }
      ]
    },
    {
      dayName: 'Thursday',
      workoutName: 'Rest Day',
      isRestDay: true,
      exercises: []
    }
  ]);

  selectMethod(method: PlanMethod): void {
    this.selectedMethod.set(method);
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  nextStep(): void {
    this.errorMessage.set('');

    if (this.currentStep() === 1) {
      this.saveTrainingProfile();
      this.currentStep.set(2);
      return;
    }

    if (this.currentStep() === 2) {
      const method = this.selectedMethod();

      if (!method) {
        this.errorMessage.set('Please choose a plan creation method.');
        return;
      }

      this.prepareSelectedMethod();
      this.currentStep.set(3);
      return;
    }

    if (this.currentStep() === 3) {
      if (!this.isPlanValid()) {
        this.errorMessage.set(
          'Please add a plan name and at least one training day with an exercise.'
        );
        return;
      }

      this.currentStep.set(4);
    }
  }

  previousStep(): void {
    if (this.currentStep() > 1) {
      this.currentStep.update(step => step - 1);
      this.errorMessage.set('');
    }
  }

  private saveTrainingProfile(): void {
    const profile = {
      goal: this.goal(),
      experience: this.experience(),
      trainingDays: this.trainingDays(),
      equipment: this.equipment(),
      progression: this.getProgressionSettings()
    };

    localStorage.setItem(
      'liftr-training-profile',
      JSON.stringify(profile)
    );
  }

  prepareSelectedMethod(): void {
    const method = this.selectedMethod();

    if (method === 'manual') {
      this.days.set([
        {
          dayName: 'Monday',
          workoutName: 'Workout A',
          isRestDay: false,
          exercises: [
            {
              name: '',
              sets: 3,
              reps: '8-12',
              weight: null,
              restSeconds: 90
            }
          ]
        }
      ]);
    }

    if (method === 'template') {
      this.loadTemplate();
    }

    if (method === 'upload') {
      this.errorMessage.set(
        'File selection is available, but automatic PDF and Excel extraction is not connected yet.'
      );
    }

    if (method === 'ai') {
      this.errorMessage.set(
        'AI plan generation is not connected yet. You can currently edit the draft manually.'
      );
    }
  }

  loadTemplate(): void {
    this.days.set([
      {
        dayName: 'Monday',
        workoutName: 'Push Day',
        isRestDay: false,
        exercises: [
          {
            name: 'Bench Press',
            sets: 4,
            reps: '6-8',
            weight: null,
            restSeconds: 180
          },
          {
            name: 'Shoulder Press',
            sets: 3,
            reps: '8-10',
            weight: null,
            restSeconds: 120
          }
        ]
      },
      {
        dayName: 'Tuesday',
        workoutName: 'Pull Day',
        isRestDay: false,
        exercises: [
          {
            name: 'Lat Pulldown',
            sets: 3,
            reps: '10-12',
            weight: null,
            restSeconds: 90
          }
        ]
      },
      {
        dayName: 'Wednesday',
        workoutName: 'Leg Day',
        isRestDay: false,
        exercises: [
          {
            name: 'Squat',
            sets: 4,
            reps: '6-8',
            weight: null,
            restSeconds: 180
          }
        ]
      },
      {
        dayName: 'Thursday',
        workoutName: 'Rest Day',
        isRestDay: true,
        exercises: []
      }
    ]);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    const allowedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel'
    ];

    if (
      !allowedTypes.includes(file.type) &&
      !/\.(pdf|xlsx|xls)$/i.test(file.name)
    ) {
      this.errorMessage.set('Please upload a PDF or Excel file.');
      return;
    }

    this.selectedFile.set(file);
    this.errorMessage.set(
      'File selected. Automatic extraction is not connected yet.'
    );
  }

  addDay(): void {
    const currentDays = this.days();

    this.days.set([
      ...currentDays,
      {
        dayName: `Day ${currentDays.length + 1}`,
        workoutName: 'New Workout',
        isRestDay: false,
        exercises: []
      }
    ]);
  }

  removeDay(dayIndex: number): void {
    this.days.update(days =>
      days.filter((_, index) => index !== dayIndex)
    );
  }

  addExercise(dayIndex: number): void {
    this.days.update(days =>
      days.map((day, index) => {
        if (index !== dayIndex) return day;

        return {
          ...day,
          exercises: [
            ...day.exercises,
            {
              name: '',
              sets: 3,
              reps: '8-12',
              weight: null,
              restSeconds: 90
            }
          ]
        };
      })
    );
  }

  removeExercise(dayIndex: number, exerciseIndex: number): void {
    this.days.update(days =>
      days.map((day, index) => {
        if (index !== dayIndex) return day;

        return {
          ...day,
          exercises: day.exercises.filter(
            (_, i) => i !== exerciseIndex
          )
        };
      })
    );
  }

  isPlanValid(): boolean {
    return !!this.planName().trim() &&
      this.days().some(day =>
        !day.isRestDay &&
        day.exercises.some(exercise => !!exercise.name.trim())
      );
  }

  private getLocalDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private getSplitName(): string {
    switch (this.selectedMethod()) {
      case 'template':
        return 'Template';
      case 'ai':
        return 'AI Generated';
      case 'upload':
        return 'Imported Plan';
      default:
        return 'Custom Plan';
    }
  }

  private getProgressionSettings(): ProgressionSettings {
    return {
      enabled: this.progressionEnabled(),
      method: this.progressionMethod(),
      upperBodyIncrementKg: this.upperBodyIncrementKg(),
      lowerBodyIncrementKg: this.lowerBodyIncrementKg(),
      isolationIncrementKg: this.isolationIncrementKg()
    };
  }

  private getMuscleGroups(workoutName: string): string[] {
    const name = workoutName.toLowerCase();

    if (name.includes('push')) return ['Chest', 'Shoulders', 'Triceps'];
    if (name.includes('pull')) return ['Back', 'Biceps'];
    if (name.includes('leg') || name.includes('squat')) return ['Quadriceps', 'Hamstrings', 'Glutes'];
    if (name.includes('chest')) return ['Chest'];
    if (name.includes('back')) return ['Back'];
    if (name.includes('shoulder')) return ['Shoulders'];
    if (name.includes('arm')) return ['Biceps', 'Triceps'];

    return ['General'];
  }

  private buildWorkoutPlan(): WorkoutPlan {
    const planDays: WorkoutDay[] = this.days().map((day, index) => ({
      dayNumber: index + 1,
      dayName: day.dayName,
      workoutName: day.workoutName,
      dayType: day.isRestDay ? 'rest' : 'training',
      muscleGroups: day.isRestDay ? ['Recovery'] : this.getMuscleGroups(day.workoutName),
      exercises: day.isRestDay
        ? []
        : day.exercises
            .filter(exercise => exercise.name.trim())
            .map(exercise => ({
              name: exercise.name.trim(),
              sets: exercise.sets,
              reps: exercise.reps.trim() || null,
              restSeconds: exercise.restSeconds,
              notes: null,
              weightKg: exercise.weight
            }))
    }));

    return {
      planName: this.planName().trim(),
      splitName: this.getSplitName(),
      cycleLength: planDays.length,
      days: planDays,
      progression: this.getProgressionSettings()
    };
  }

  async activatePlan(): Promise<void> {
    this.errorMessage.set('');
    this.successMessage.set('');

    if (this.isActivating) return;

    if (!this.isPlanValid()) {
      this.errorMessage.set('Please complete your workout plan first.');
      return;
    }

    this.isActivating = true;

    try {
      const plan = this.buildWorkoutPlan();

      // Keep training-day, equipment and progression preferences available
      // to the existing dashboard while its API integration is completed.
      this.saveTrainingProfile();

      // Preserve body measurements while saving any goal/experience edits.
      const currentProfile = await firstValueFrom(
        this.http.get<{
          age: number | null;
          heightCm: number | null;
          currentWeightKg: number | null;
          goal: string | null;
          experienceLevel: string | null;
        }>(`${this.apiUrl}/api/user/profile`)
      );

      await firstValueFrom(
        this.http.put(`${this.apiUrl}/api/user/profile`, {
          age: currentProfile.age,
          heightCm: currentProfile.heightCm,
          currentWeightKg: currentProfile.currentWeightKg,
          goal: this.goal(),
          experienceLevel: this.experience()
        })
      );

      // If activation previously failed, reuse the created plan instead of
      // creating a duplicate plan on the next attempt.
      if (!this.createdPlanId) {
        const created = await firstValueFrom(
          this.workoutsService.createPlan(plan)
        );

        this.createdPlanId = created.id;
      }

      const planId = this.createdPlanId;

      if (!planId) {
        throw new Error('Workout plan was not created successfully.');
      }

      const activated = await firstValueFrom(
        this.workoutsService.activatePlan(planId)
      );

      const activationDate = this.getLocalDateKey(new Date());

      // Temporary compatibility cache for the current dashboard.
      localStorage.setItem(
        'liftr-active-workout-plan',
        JSON.stringify({
          plan: activated,
          activationDate
        })
      );

      this.successMessage.set('Your training plan is activated!');
      await this.router.navigate(['/dashboard']);
    } catch (error) {
      console.error('Unable to activate workout plan:', error);
      this.errorMessage.set(
        'Unable to save your plan. Please check your connection and try again.'
      );
    } finally {
      this.isActivating = false;
    }
  }
}
