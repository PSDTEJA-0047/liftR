
import { Routes } from '@angular/router';

import { Login } from './features/auth/pages/login/login';
import { Register } from './features/auth/pages/register/register';
import { Dashboard } from './features/dashboard/pages/dashboard/dashboard';
import { PlanSetup } from './features/onboarding/pages/plan-setup/plan-setup';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },

  { path: 'login', component: Login },
  { path: 'register', component: Register },

  { path: 'onboarding/plan-setup', component: PlanSetup },

  { path: 'dashboard', component: Dashboard },

  { path: '**', redirectTo: 'login' },
];
