
export interface WorkoutExercise {
  name: string;
  sets: number | null;
  reps: string | null;
  restSeconds: number | null;
  notes: string | null;
  weightKg?: number | null;
}

export interface WorkoutDay {
  dayNumber: number;
  dayName: string;
  workoutName: string;
  dayType: 'training' | 'rest';
  muscleGroups: string[];
  exercises: WorkoutExercise[];
}

export interface WorkoutPlan {
  planName: string;
  splitName: string;
  cycleLength: number;
  days: WorkoutDay[];
}
