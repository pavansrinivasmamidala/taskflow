import { LiveAnnouncer } from '@angular/cdk/a11y';
import { AsyncPipe } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSort, MatSortModule, Sort } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { combineLatest, debounceTime, distinctUntilChanged, map, merge, startWith, Subject, switchMap } from 'rxjs';
import { formatDate, isOverdue, todayIso } from '../../core/dates';
import { MembersStore } from '../../core/data/members.store';
import { ProjectsStore } from '../../core/data/projects.store';
import { TasksApi } from '../../core/data/tasks-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { CATEGORY_LABELS, PRIORITIES, PRIORITY_LABELS, type ColumnCategory } from '../../core/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { PriorityBadgeComponent } from '../../shared/priority-badge.component';
import { TaskDialogService } from '../../shared/task-dialog.service';
import { EMPTY_FILTER, rowMatches, sortValue, toRows, type TaskRow, type TaskTableFilter } from './task-table';

@Component({
  selector: 'tf-all-tasks-page',
  imports: [
    AsyncPipe,
    ReactiveFormsModule,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    AvatarComponent,
    PriorityBadgeComponent,
  ],
  templateUrl: './all-tasks.page.html',
  styleUrl: './all-tasks.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AllTasksPage implements AfterViewInit {
  private readonly api = inject(TasksApi);
  private readonly dialogs = inject(TaskDialogService);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly destroyRef = inject(DestroyRef);
  readonly projects = inject(ProjectsStore);
  readonly members = inject(MembersStore);

  readonly displayedColumns = ['title', 'project', 'status', 'assignee', 'priority', 'dueDate'];
  readonly priorities = PRIORITIES;
  readonly priorityLabels = PRIORITY_LABELS;
  readonly categories = Object.entries(CATEGORY_LABELS) as Array<[ColumnCategory, string]>;
  readonly dataSource = new MatTableDataSource<TaskRow>([]);
  readonly loaded = signal(false);
  readonly resultCount = signal(0);
  readonly today = todayIso();
  readonly membersById$ = this.members.byId$;

  private readonly sort = viewChild.required(MatSort);
  private readonly paginator = viewChild.required(MatPaginator);
  private readonly refresh$ = new Subject<void>();

  readonly filters = inject(FormBuilder).nonNullable.group<TaskTableFilter>({ ...EMPTY_FILTER });

  constructor() {
    this.projects.load();
    this.members.load();
    this.dataSource.filterPredicate = rowMatches;
    this.dataSource.sortingDataAccessor = sortValue;

    // Reload tasks and columns on demand and after any task change; join with projects and members.
    const tasksAndColumns$ = merge(this.refresh$, this.api.changes$, inject(AuthService).workspaceChanged$).pipe(
      startWith(undefined),
      debounceTime(50),
      switchMap(() => combineLatest([this.api.list(), this.api.allColumns()])),
    );
    combineLatest([tasksAndColumns$, this.projects.items$, this.members.items$])
      .pipe(
        map(([[tasks, columns], projects, members]) => toRows(tasks, projects, members, columns)),
        takeUntilDestroyed(),
      )
      .subscribe((rows) => {
        this.dataSource.data = rows;
        this.loaded.set(true);
        this.updateCount(false);
      });

    // Text filter is debounced; selects apply immediately.
    this.filters.valueChanges
      .pipe(
        debounceTime(200),
        map(() => JSON.stringify(this.filters.getRawValue())),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((f) => {
        this.dataSource.filter = f;
        this.paginator().firstPage();
        this.updateCount(true);
      });
  }

  ngAfterViewInit(): void {
    this.dataSource.sort = this.sort();
    this.dataSource.paginator = this.paginator();
    this.sort()
      .sortChange.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((s: Sort) => {
        const header =
          {
            title: 'title',
            project: 'project',
            status: 'status',
            assignee: 'assignee',
            priority: 'priority',
            dueDate: 'due date',
          }[s.active] ?? s.active;
        this.announcer.announce(
          s.direction
            ? `Sorted by ${header}, ${s.direction === 'asc' ? 'ascending' : 'descending'}.`
            : 'Sorting removed.',
        );
      });
  }

  private updateCount(announce: boolean): void {
    const n = this.dataSource.filteredData.length;
    this.resultCount.set(n);
    if (announce) this.announcer.announce(`${n} ${n === 1 ? 'task' : 'tasks'} match the filters.`);
  }

  clearFilters(): void {
    this.filters.reset({ ...EMPTY_FILTER });
  }

  hasFilters(): boolean {
    const f = this.filters.getRawValue();
    return Object.values(f).some(Boolean);
  }

  open(row: TaskRow): void {
    this.dialogs.edit(row.id).subscribe();
  }

  newTask(): void {
    this.dialogs.create(this.filters.getRawValue().projectId || undefined).subscribe();
  }

  formatDate = formatDate;
  overdue(row: TaskRow): boolean {
    return isOverdue(row.task.dueDate, row.category === 'done', this.today);
  }
}
