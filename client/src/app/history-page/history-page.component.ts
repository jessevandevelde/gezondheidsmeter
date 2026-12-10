import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LoginPageService } from '../login-page/login-page.service';

interface DayResult {
  date: string
  score: number
  movement: number
  sleep: number
}

interface CalendarDay {
  date: Date
  key: string
  label: string
  inMonth: boolean
  future: boolean
  result: DayResult | undefined
}

const daysInWeek = 7;
const twoDaysAgo = -2;
const threeDaysAgo = -3;

function dateKey(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-');
}

function firstOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addDays(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

@Component({
  selector: 'gm-history-page',
  imports: [RouterLink],
  templateUrl: './history-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryPageComponent {
  protected readonly session = inject(LoginPageService);
  protected readonly weekdays = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];
  protected readonly today = new Date();
  protected readonly monthFormatter = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric' });
  protected readonly dayFormatter = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'full' });
  protected readonly demoResults: readonly DayResult[] = [
    { date: dateKey(addDays(this.today, -1)), score: 78, movement: 82, sleep: 74 },
    { date: dateKey(addDays(this.today, twoDaysAgo)), score: 74, movement: 76, sleep: 72 },
    { date: dateKey(addDays(this.today, threeDaysAgo)), score: 70, movement: 72, sleep: 68 },
  ];

  protected readonly selected = signal(addDays(this.today, this.session.isDemo() ? -1 : 0));
  protected readonly month = signal(firstOfMonth(this.selected()));
  protected readonly monthLabel = computed(() => this.monthFormatter.format(this.month()));
  protected readonly selectedLabel = computed(() => this.dayFormatter.format(this.selected()));
  protected readonly selectedKey = computed(() => dateKey(this.selected()));
  protected readonly nextDisabled = computed(() => this.month().getTime() >= firstOfMonth(this.today).getTime());
  protected readonly results = computed(() => this.session.isDemo() ? this.demoResults : []);
  protected readonly result = computed(() => this.results().find(entry => entry.date === this.selectedKey()));

  protected readonly calendar = computed(() => {
    const month = this.month();
    const offset = (month.getDay() + daysInWeek - 1) % daysInWeek;
    const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells = Math.ceil((offset + length) / daysInWeek) * daysInWeek;

    return Array.from({ length: cells }, (_, index): CalendarDay => {
      const date = addDays(month, index - offset);
      const key = dateKey(date);

      return {
        date,
        key,
        label: this.dayFormatter.format(date),
        inMonth: date.getMonth() === month.getMonth(),
        future: date.getTime() > this.today.getTime(),
        result: this.results().find(entry => entry.date === key),
      };
    });
  });

  protected readonly monthCount = computed(() => this.calendar().filter(day => day.inMonth && day.result).length);

  protected changeMonth(amount: number): void {
    const current = this.month();
    const next = new Date(current.getFullYear(), current.getMonth() + amount, 1);

    if (next.getTime() <= firstOfMonth(this.today).getTime()) {
      this.month.set(next);
      this.selected.set(next);
    }
  }

  protected selectDay(day: CalendarDay): void {
    if (day.inMonth && !day.future) {
      this.selected.set(day.date);
    }
  }

  protected goToday(): void {
    this.month.set(firstOfMonth(this.today));
    this.selected.set(this.today);
  }
}
