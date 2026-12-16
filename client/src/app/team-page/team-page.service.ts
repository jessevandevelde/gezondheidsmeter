import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { LoginPageService } from '../login-page/login-page.service';
import type { TeamInvitation, TeamOverview, TeamStats } from './team-page.interfaces';

@Injectable({ providedIn: 'root' })
export class TeamPageService {
  private readonly session = inject(LoginPageService);

  public overview(): Observable<TeamOverview> {
    return this.session.get<TeamOverview>('/api/team');
  }

  public stats(): Observable<TeamStats> {
    return this.session.get<TeamStats>('/api/team/stats');
  }

  public invite(label: string): Observable<TeamInvitation> {
    return this.session.post<TeamInvitation>('/api/team/invitations', { label });
  }

  public deleteInvitation(id: number): Observable<void> {
    return this.session.delete(`/api/team/invitations/${String(id)}`);
  }

  public revokeMember(id: number): Observable<unknown> {
    return this.session.post<unknown>(`/api/team/members/${String(id)}/revoke`, {});
  }
}
