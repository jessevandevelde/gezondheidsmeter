import { inject } from '@angular/core';
import { Router } from '@angular/router';
import type { ActivatedRouteSnapshot, RouterStateSnapshot, Routes, UrlTree } from '@angular/router';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { FeaturePageComponent } from './feature-page/feature-page.component';
import { HistoryPageComponent } from './history-page/history-page.component';
import { LoginPageComponent } from './login-page/login-page.component';
import { LoginPageService } from './login-page/login-page.service';
import { ProfilePageComponent } from './profile-page/profile-page.component';
import { RegisterPageComponent } from './register-page/register-page.component';
import { TeamPageComponent } from './team-page/team-page.component';
import { TodayPageComponent } from './today-page/today-page.component';

const requireSession = (_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Observable<boolean | UrlTree> => {
  const auth = inject(LoginPageService);
  const router = inject(Router);

  return auth.restore().pipe(map(signedIn => signedIn || router.createUrlTree(
    [auth.mustChangePassword() ? '/wachtwoord' : '/inloggen'],
    { queryParams: { terug: state.url } },
  )));
};

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'vandaag' },
  { path: 'inloggen', component: LoginPageComponent },
  { path: 'wachtwoord', component: LoginPageComponent },
  { path: 'registreren', component: RegisterPageComponent },
  { path: 'vandaag', component: TodayPageComponent },
  { path: 'check-in', component: FeaturePageComponent, canActivate: [requireSession] },
  { path: 'artikelen', component: FeaturePageComponent },
  { path: 'dagboek', component: HistoryPageComponent, canActivate: [requireSession] },
  { path: 'profiel', component: ProfilePageComponent, canActivate: [requireSession] },
  { path: 'team', component: TeamPageComponent, canActivate: [requireSession] },
  { path: '**', redirectTo: 'inloggen' },
];
