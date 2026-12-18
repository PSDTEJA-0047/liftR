import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';

export interface StartWorkoutSessionRequest {
  workoutName: string;
  workoutPlanId?: string | null;
  workoutDate?: string;
}

export interface SaveCompletedSetRequest {
  exerciseName: string;
  setNumber: number;
  weightKg: number | null;
  repsCompleted: number | null;
  isCompleted: boolean;
}

export interface WorkoutSessionSetResponse {
  id: string;
  exerciseName: string;
  setNumber: number;
  weightKg: number | null;
  repsCompleted: number | null;
  isCompleted: boolean;
  completedAt: string | null;
}

export interface WorkoutSessionResponse {
  id: string;
  workoutPlanId: string | null;
  workoutName: string;
  workoutDate: string;
  startedAt: string;
  completedAt: string | null;
  status: string;
  totalSets: number;
  completedSets: number;
  totalVolumeKg: number;
  sets: WorkoutSessionSetResponse[];
}

@Injectable({
  providedIn: 'root'
})
export class WorkoutSessionsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/api/workout-sessions`;

  start(request: StartWorkoutSessionRequest): Observable<WorkoutSessionResponse> {
    return this.http.post<WorkoutSessionResponse>(`${this.apiUrl}/start`, request);
  }

  getSession(sessionId: string): Observable<WorkoutSessionResponse> {
    return this.http.get<WorkoutSessionResponse>(`${this.apiUrl}/${sessionId}`);
  }

  saveSets(
    sessionId: string,
    sets: SaveCompletedSetRequest[]
  ): Observable<WorkoutSessionResponse> {
    return this.http.post<WorkoutSessionResponse>(`${this.apiUrl}/${sessionId}/sets`, { sets });
  }

  finish(sessionId: string): Observable<WorkoutSessionResponse> {
    return this.http.post<WorkoutSessionResponse>(`${this.apiUrl}/${sessionId}/finish`, {});
  }

  skip(sessionId: string): Observable<WorkoutSessionResponse> {
    return this.http.post<WorkoutSessionResponse>(`${this.apiUrl}/${sessionId}/skip`, {});
  }

  getHistory(): Observable<WorkoutSessionResponse[]> {
    return this.http.get<WorkoutSessionResponse[]>(`${this.apiUrl}/history`);
  }
}
