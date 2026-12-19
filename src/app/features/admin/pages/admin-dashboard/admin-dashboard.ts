import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../../environments/environment';

interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  emailVerified: boolean;
  activePlanName: string | null;
  activeSplitName: string | null;
}

interface AdminDashboardResponse {
  totalUsers: number;
  newUsersToday: number;
  users: AdminUser[];
}

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <main class="admin-page">
      <header class="admin-header">
        <div>
          <h1>LIFTR Admin</h1>
          <p>User management</p>
        </div>
        <a routerLink="/dashboard" class="back-link">Back to app</a>
      </header>

      @if (error) {
        <p class="error">{{ error }}</p>
      }

      <section class="stats">
        <article class="stat">
          <span>Total users</span>
          <strong>{{ data?.totalUsers ?? '—' }}</strong>
        </article>
        <article class="stat">
          <span>New today</span>
          <strong>{{ data?.newUsersToday ?? '—' }}</strong>
        </article>
      </section>

      <section class="users-section">
        <div class="list-header">
          <h2>Registered users</h2>
          <input
            type="search"
            placeholder="Search name or email"
            aria-label="Search users"
            (input)="searchUsers($event)"
          />
        </div>

        @if (loading) {
          <p class="muted">Loading users...</p>
        } @else if (data && data.users.length === 0) {
          <p class="muted">No users found.</p>
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Registered</th>
                  <th>Status</th>
                  <th>Workout plan</th>
                </tr>
              </thead>
              <tbody>
                @for (user of data?.users ?? []; track user.id) {
                  <tr>
                    <td>
                      <strong>{{ user.fullName }}</strong>
                      <small>{{ user.email }}</small>
                    </td>
                    <td>{{ user.createdAt | date:'dd MMM yyyy' }}</td>
                    <td>
                      <span [class.verified]="user.emailVerified">
                        {{ user.emailVerified ? 'Verified' : 'Unverified' }}
                      </span>
                    </td>
                    <td>
                      {{ user.activePlanName || 'No plan' }}
                      @if (user.activeSplitName) {
                        <small>{{ user.activeSplitName }}</small>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </main>
  `,
  styles: [`
    :host { display:block; min-height:100vh; background:var(--background, #f6f6f3); color:var(--text, #252820); }
    .admin-page { max-width:1100px; margin:auto; padding:28px 20px; }
    .admin-header,.list-header { display:flex; align-items:center; justify-content:space-between; gap:16px; }
    h1 { font-size:24px; margin:0; }
    h2 { font-size:17px; margin:0; }
    p { margin:5px 0 0; color:#85877f; font-size:13px; }
    .back-link { color:inherit; font-size:13px; text-decoration:none; }
    .stats { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; margin:24px 0; }
    .stat,.users-section { background:var(--card-background, #fff); border:1px solid var(--border-color, #e7e8e2); border-radius:12px; padding:17px; }
    .stat span { display:block; color:#85877f; font-size:12px; }
    .stat strong { display:block; font-size:27px; margin-top:6px; }
    input { width:250px; max-width:55%; padding:10px 12px; border:1px solid #dedfd8; border-radius:8px; background:transparent; color:inherit; }
    .table-wrap { overflow-x:auto; margin-top:18px; }
    table { width:100%; border-collapse:collapse; text-align:left; font-size:13px; }
    th { color:#85877f; font-weight:500; font-size:11px; text-transform:uppercase; }
    th,td { padding:13px 10px; border-bottom:1px solid var(--border-color, #e7e8e2); vertical-align:top; }
    td strong,td small { display:block; }
    td small { color:#85877f; margin-top:4px; font-size:12px; }
    .verified { color:#39845c; }
    .muted { padding:20px 0; color:#85877f; }
    .error { color:#b42318; margin:18px 0; }
    @media(max-width:650px) {
      .admin-page { padding:20px 12px; }
      .list-header { align-items:flex-start; flex-direction:column; }
      input { width:100%; max-width:none; box-sizing:border-box; }
      table { min-width:650px; }
    }
  `]
})
export class AdminDashboard {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/api/admin/dashboard`;

  data: AdminDashboardResponse | null = null;
  loading = true;
  error = '';
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.loadUsers();
  }

  searchUsers(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadUsers(value), 300);
  }

  private loadUsers(search = ''): void {
    this.loading = true;
    this.error = '';

    let params = new HttpParams();
    if (search.trim()) params = params.set('search', search.trim());

    this.http.get<AdminDashboardResponse>(this.apiUrl, { params }).subscribe({
      next: response => {
        this.data = response;
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.error = err.status === 403
          ? 'Access denied. This account is not an admin.'
          : err.status === 401
            ? 'Please log in again.'
            : 'Could not load admin data. Please try again.';
      }
    });
  }
}

