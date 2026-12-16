import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { TeamStats } from '../../team-page.interfaces';

const dateFormat = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', timeZone: 'UTC' });

@Component({
  selector: 'gm-team-stats',
  templateUrl: './team-stats.component.html',
  styleUrl: './team-stats.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamStatsComponent {
  public readonly stats = input.required<TeamStats>();

  protected readonly week = computed(() => {
    const { weekStart, weekEnd } = this.stats();

    return `${dateFormat.format(new Date(weekStart))} t/m ${dateFormat.format(new Date(weekEnd))}`;
  });

  // An arrow and words, so the difference is clear without colour.
  protected difference(score: number, previous: number | null): string {
    if (previous === null) {
      return 'Geen vergelijking';
    }

    const points = score - previous;

    if (points === 0) {
      return 'Gelijk gebleven';
    }

    return points > 0 ? `▲ ${String(points)} hoger` : `▼ ${String(-points)} lager`;
  }
}
