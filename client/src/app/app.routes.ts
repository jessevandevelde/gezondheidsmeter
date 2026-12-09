import { inject } from '@angular/core';
import { Router } from '@angular/router';
import type { Routes, UrlTree } from '@angular/router';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { HistoryPageComponent } from './history-page/history-page.component';
import { LoginPageComponent } from './login-page/login-page.component';
import { LoginPageService } from './login-page/login-page.service';
import { ProfilePageComponent } from './profile-page/profile-page.component';
import { RegisterPageComponent } from './register-page/register-page.component';
import { TodayPageComponent } from './today-page/today-page.component';

const requireSession = (): Observable<boolean | UrlTree> => {
  const auth = inject(LoginPageService);
  const router = inject(Router);

  return auth.restore().pipe(map(signedIn => signedIn || router.createUrlTree(['/inloggen'])));
};

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inloggen' },
  { path: 'inloggen', component: LoginPageComponent },
  { path: 'registreren', component: RegisterPageComponent },
  { path: 'vandaag', component: TodayPageComponent, canActivate: [requireSession] },
  { path: 'dagboek', component: HistoryPageComponent, canActivate: [requireSession] },
  { path: 'profiel', component: ProfilePageComponent, canActivate: [requireSession] },
  { path: '**', redirectTo: 'inloggen' },
];
