import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';

export interface ExerciseReminder {
  id: string;
  exerciseName: string;
  lastWeightKg: number | null;
  lastPerformedDate: string | null;
  isHandled: boolean;
  remindAt: string | null;
}

export interface SaveExerciseReminderRequest {
  exerciseName: string;
  lastWeightKg: number | null;
  lastPerformedDate: string | null;
  isHandled?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ExerciseRemindersService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/api/exercise-reminders`;

  getReminders(): Observable<ExerciseReminder[]> {
    return this.http.get<ExerciseReminder[]>(this.apiUrl);
  }

  saveReminder(
    request: SaveExerciseReminderRequest
  ): Observable<ExerciseReminder> {
    return this.http.post<ExerciseReminder>(this.apiUrl, {
      ...request,
      isHandled: request.isHandled ?? false
    });
  }

  handleReminder(id: string): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/${id}/handled`, {});
  }

  deleteReminder(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
