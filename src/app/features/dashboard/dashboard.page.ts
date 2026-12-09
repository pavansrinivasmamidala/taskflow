import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { catchError, debounceTime, map, merge, of, shareReplay, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { formatDate, todayIso } from '../../core/dates';
import { MembersStore } from '../../core/data/members.store';
import { TasksApi } from '../../core/data/tasks-api.service';
import type { Dashboard } from '../../core/models';
import { PriorityBadgeComponent } from '../../shared/priority-badge.component';
import { TaskDialogService } from '../../shared/task-dialog.service';
import { BarChartComponent, type ChartRow } from './bar-chart.component';

interface DashboardView {
  data: Dashboard;
  status: ChartRow[];
  assignees: ChartRow[];
}

@Component({
  selector: 'tf-dashboard-page',
  imports: [AsyncPipe, MatButtonModule, MatIconModule, BarChartComponent, PriorityBadgeComponent],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly api = inject(TasksApi);
  private readonly dialogs = inject(TaskDialogService);
  readonly membersById$ = inject(MembersStore).byId$;
  readonly formatDate = formatDate;

  /** Refetches whenever a task changes anywhere in the app, or the demo is reset. */
  readonly view$ = merge(this.api.changes$, inject(AuthService).workspaceChanged$).pipe(
    startWith(undefined),
    debounceTime(50),
    switchMap(() =>
      this.api.dashboard(todayIso()).pipe(
        map((data): DashboardView | 'error' => ({
          data,
          status: data.byStatus.map((s) => ({ label: s.label, values: [s.count] })),
          assignees: data.byAssignee.map((a) => ({ label: a.name, values: [a.open, a.done] })),
        })),
        catchError(() => of('error' as const)),
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  constructor() {
    inject(MembersStore).load();
  }

  open(taskId: string): void {
    this.dialogs.edit(taskId).subscribe();
  }
}
