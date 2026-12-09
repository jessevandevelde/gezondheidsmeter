import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'gm-feature-page',
  imports: [RouterLink],
  templateUrl: './feature-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeaturePageComponent {
  protected readonly isCheckIn = inject(ActivatedRoute).snapshot.routeConfig?.path === 'check-in';
}
