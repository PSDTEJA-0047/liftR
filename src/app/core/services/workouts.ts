
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { WorkoutPlan } from '../workout-plan.model';

export interface WorkoutPlanResponse extends WorkoutPlan {
  id: string;
  isActive: boolean;
  activationDate: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class WorkoutsService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiUrl}/api/workouts`;

  getPlans(): Observable<WorkoutPlanResponse[]> {
    return this.http.get<WorkoutPlanResponse[]>(this.apiUrl);
  }

  getActivePlan(): Observable<WorkoutPlanResponse> {
    return this.http.get<WorkoutPlanResponse>(
      `${this.apiUrl}/active`
    );
  }

  createPlan(plan: WorkoutPlan): Observable<WorkoutPlanResponse> {
    return this.http.post<WorkoutPlanResponse>(
      this.apiUrl,
      plan
    );
  }

  activatePlan(planId: string): Observable<WorkoutPlanResponse> {
    return this.http.put<WorkoutPlanResponse>(
      `${this.apiUrl}/${planId}/activate`,
      {}
    );
  }
}
