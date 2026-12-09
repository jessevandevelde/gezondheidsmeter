import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'gm-header',
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderComponent {}
