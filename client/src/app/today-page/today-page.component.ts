import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LoginPageService } from '../login-page/login-page.service';

interface ThemeResult {
  id: number
  name: string
  score: number
  label: string
}

type TodayResult = { checkedIn: false } | {
  checkedIn: true
  total: number
  streak: number
  longestStreak: number
  pillars: ThemeResult[]
};

@Component({
  selector: 'gm-today-page',
  imports: [RouterLink],
  templateUrl: './today-page.component.html',
  styleUrl: './today-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodayPageComponent {
  protected readonly session = inject(LoginPageService);
  protected readonly date = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'full', timeZone: 'Europe/Amsterdam' }).format(new Date());
  protected readonly days = ['M', 'D', 'W', 'D', 'V', 'Z', 'Z'];
  protected readonly result = signal<TodayResult | null>(null);
  protected readonly loading = signal(true);
  protected readonly unavailable = signal(false);
  protected readonly themes = [
    { name: 'Werk & studie', score: 82, color: 'work' },
    { name: 'Sport & beweging', score: 78, color: 'sport' },
    { name: 'Voeding', score: 76, color: 'food' },
    { name: 'Alcohol', score: 90, color: 'alcohol' },
    { name: 'Roken & drugs', score: 100, color: 'substances' },
    { name: 'Slaap', score: 64, color: 'sleep' },
  ];

  protected readonly completed = computed(() => {
    const result = this.result();

    return result?.checkedIn ? result : null;
  });

  protected readonly dashboardThemes = computed(() => {
    const completed = this.completed();

    if (this.session.isDemo()) {
      return this.themes.map(theme => ({ ...theme, label: 'Voorbeeldscore' }));
    }

    if (completed) {
      return completed.pillars.map(theme => ({ ...theme, color: theme.label }));
    }

    return this.themes.map(theme => ({
      ...theme,
      score: null,
      label: this.loading() ? 'Laden…' : this.unavailable() ? 'Niet beschikbaar' : 'Nog geen score vandaag',
    }));
  });

  private readonly router = inject(Router);

  public constructor() {
    this.session.restore().subscribe((signedIn) => {
      if (this.session.mustChangePassword()) {
        void this.router.navigateByUrl('/wachtwoord');

        return;
      }

      if (signedIn && !this.session.isDemo()) {
        this.load();
      }
      else {
        this.loading.set(false);
      }
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.unavailable.set(false);
    this.session.get<TodayResult>('/api/checkin/result').subscribe({
      next: (result) => {
        this.result.set(result);
        this.loading.set(false);
      },
      error: () => {
        this.unavailable.set(true);
        this.loading.set(false);
      },
    });
  }
}
