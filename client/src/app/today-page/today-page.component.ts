import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'gm-today-page',
  templateUrl: './today-page.component.html',
  styleUrl: './today-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodayPageComponent {}
