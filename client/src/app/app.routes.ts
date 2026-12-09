import type { Routes } from '@angular/router';
import { LoginPageComponent } from './login-page/login-page.component';
import { TodayPageComponent } from './today-page/today-page.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inloggen' },
  { path: 'inloggen', component: LoginPageComponent },
  { path: 'vandaag', component: TodayPageComponent },
  { path: '**', redirectTo: 'inloggen' },
];
