import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { TeamLicenses } from '../../team-page.interfaces';

@Component({
  selector: 'gm-team-licenses',
  templateUrl: './team-licenses.component.html',
  styleUrl: './team-licenses.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamLicensesComponent {
  public readonly licenses = input.required<TeamLicenses>();

  protected readonly items = computed(() => {
    const { total, inUse, outstanding, available } = this.licenses();

    return [
      { name: 'Totaal', value: total },
      { name: 'In gebruik', value: inUse },
      { name: 'Uitstaand', value: outstanding },
      { name: 'Beschikbaar', value: available },
    ];
  });
}
