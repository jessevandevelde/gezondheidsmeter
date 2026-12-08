import type { Routes } from '@angular/router';
import { LoginComponent } from './features/auth/login.component';
import { TodayComponent } from './features/today/today.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inloggen' },
  { path: 'inloggen', component: LoginComponent },
  { path: 'vandaag', component: TodayComponent },
  { path: '**', redirectTo: 'inloggen' },
];
