import { Routes } from '@angular/router';

import { Login } from './features/auth/pages/login/login';
import { Register } from './features/auth/pages/register/register';
import { Dashboard } from './features/dashboard/pages/dashboard/dashboard';
import { PlanSetup } from './features/onboarding/pages/plan-setup/plan-setup';

import { authGuard } from './core/guards/auth.guard';
import { AdminDashboard } from './features/admin/pages/admin-dashboard/admin-dashboard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },

  { path: 'login', component: Login },
  { path: 'register', component: Register },

  {
    path: 'onboarding/plan-setup',
    component: PlanSetup,
    canActivate: [authGuard]
  },

  {
    path: 'dashboard',
    component: Dashboard,
    canActivate: [authGuard]
  },

  { path: 'admin', component: AdminDashboard, canActivate: [authGuard] },

  { path: '**', redirectTo: 'login' }
];
