
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface AuthResponse {
  userId: string;
  fullName: string;
  email: string;
  accessToken: string;
  expiresAt: string;
}

export interface AuthUser {
  userId: string;
  fullName: string;
  email: string;
  expiresAt: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiUrl}/api/auth`;
  private readonly tokenKey = 'liftr-access-token';
  private readonly userKey = 'liftr-auth-user';

  register(request: RegisterRequest): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/register`, request)
      .pipe(tap(response => this.saveSession(response)));
  }

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/login`, request)
      .pipe(tap(response => this.saveSession(response)));
  }

  private saveSession(response: AuthResponse): void {
    localStorage.setItem(this.tokenKey, response.accessToken);

    localStorage.setItem(
      this.userKey,
      JSON.stringify({
        userId: response.userId,
        fullName: response.fullName,
        email: response.email,
        expiresAt: response.expiresAt
      } satisfies AuthUser)
    );
  }

  getToken(): string | null {
    const token = localStorage.getItem(this.tokenKey);
    const user = this.getStoredUser();

    if (!token || !user) {
      this.logout();
      return null;
    }

    const expiry = new Date(user.expiresAt).getTime();

    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
      this.logout();
      return null;
    }

    return token;
  }

  getCurrentUser(): AuthUser | null {
    if (!this.getToken()) {
      return null;
    }

    return this.getStoredUser();
  }

  private getStoredUser(): AuthUser | null {
    const value = localStorage.getItem(this.userKey);

    if (!value) return null;

    try {
      return JSON.parse(value) as AuthUser;
    } catch {
      return null;
    }
  }

  isAuthenticated(): boolean {
    return this.getToken() !== null;
  }

  logout(): void {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
  }
}
