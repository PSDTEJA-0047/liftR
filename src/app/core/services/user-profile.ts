
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface UserProfile {
  age: number | null;
  heightCm: number | null;
  currentWeightKg: number | null;
  goal: string | null;
  experienceLevel: string | null;
  updatedAt?: string | null;
}

export interface UserProfileRequest {
  age: number | null;
  heightCm: number | null;
  currentWeightKg: number | null;
  goal: string | null;
  experienceLevel: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class UserProfileService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiUrl}/api/user`;

  getProfile(): Observable<UserProfile> {
    return this.http.get<UserProfile>(
      `${this.apiUrl}/profile`
    );
  }

  updateProfile(
    profile: UserProfileRequest
  ): Observable<UserProfile> {
    return this.http.put<UserProfile>(
      `${this.apiUrl}/profile`,
      profile
    );
  }
}
