import { LiveAnnouncer } from '@angular/cdk/a11y';
import { COMMA, ENTER } from '@angular/cdk/keycodes';
import { AsyncPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatChipInputEvent, MatChipsModule } from '@angular/material/chips';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { catchError, distinctUntilChanged, EMPTY, filter, finalize, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { fromIsoDate } from '../../core/dates';
import { MembersStore } from '../../core/data/members.store';
import { ProjectsStore } from '../../core/data/projects.store';
import { TasksApi, type TaskChange } from '../../core/data/tasks-api.service';
import {
  apiErrorOf,
  PRIORITIES,
  PRIORITY_LABELS,
  type BoardColumn,
  type Comment,
  type Priority,
  type Task,
} from '../../core/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { ConfirmService } from '../../shared/confirm.service';
import { ErrorSummaryComponent, type FieldError } from '../../shared/error-summary.component';
import type { TaskDialogData } from '../../shared/task-dialog.service';
import { FORM_FIELD_DEFAULTS } from '../../shared/form-defaults';
import {
  asIsoDate,
  dueDateNotInPast,
  errorMessage,
  GroupErrorStateMatcher,
  notBlank,
  startNotAfterDue,
  uniqueTitleInBoard,
} from '../../shared/validators';

/** Field order, labels and element ids for the error summary. */
const FIELDS = [
  ['title', 'Title', 'task-title'],
  ['projectId', 'Project', 'task-project'],
  ['columnId', 'Status', 'task-status'],
  ['description', 'Description', 'task-description'],
  ['startDate', 'Start date', 'task-start'],
  ['dueDate', 'Due date', 'task-due'],
] as const;

type FieldKey = (typeof FIELDS)[number][0];

@Component({
  selector: 'tf-task-dialog',
  imports: [
    AsyncPipe,
    DatePipe,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatChipsModule,
    MatIconModule,
    MatProgressSpinnerModule,
    AvatarComponent,
    ErrorSummaryComponent,
  ],
  templateUrl: './task-dialog.component.html',
  styleUrl: './task-dialog.component.scss',
  providers: [FORM_FIELD_DEFAULTS, provideNativeDateAdapter()],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskDialogComponent {
  readonly data = inject<TaskDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<TaskDialogComponent, TaskChange>>(MatDialogRef);
  private readonly api = inject(TasksApi);
  private readonly fb = inject(FormBuilder);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  readonly auth = inject(AuthService);
  readonly members = inject(MembersStore);
  readonly projects = inject(ProjectsStore);

  readonly isEdit = this.data.mode === 'edit';
  readonly priorities = PRIORITIES;
  readonly priorityLabels = PRIORITY_LABELS;
  readonly separatorKeys = [ENTER, COMMA] as const;
  readonly startMatcher = new GroupErrorStateMatcher('startAfterDue');
  private readonly summary = viewChild(ErrorSummaryComponent);

  readonly task = signal<Task | null>(null);
  readonly columns = signal<BoardColumn[]>([]);
  private readonly boardTitles = signal<Array<{ id: string; title: string }>>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly formError = signal<string | null>(null);
  readonly comments = signal<Comment[]>([]);
  readonly commentsLoading = signal(false);
  readonly postingComment = signal(false);

  readonly form = this.fb.group(
    {
      title: this.fb.nonNullable.control('', [
        Validators.required,
        notBlank,
        Validators.maxLength(120),
        uniqueTitleInBoard(() => this.otherTitles()),
      ]),
      projectId: this.fb.nonNullable.control('', Validators.required),
      columnId: this.fb.nonNullable.control('', Validators.required),
      description: this.fb.nonNullable.control('', Validators.maxLength(4000)),
      assigneeId: this.fb.control<string | null>(null),
      priority: this.fb.nonNullable.control<Priority>('medium'),
      labels: this.fb.nonNullable.control<string[]>([]),
      startDate: this.fb.control<Date | null>(null),
      dueDate: this.fb.control<Date | null>(null, dueDateNotInPast({ allow: () => this.task()?.dueDate ?? null })),
    },
    { validators: startNotAfterDue() },
  );

  readonly commentForm = this.fb.nonNullable.group({
    body: ['', [Validators.required, notBlank, Validators.maxLength(2000)]],
  });

  /**
   * Bumps on every form event (value, status, touched, submit) and on every save attempt, so the
   * summary is rebuilt even when the overall status stays INVALID between attempts.
   */
  private readonly formEvents = toSignal(this.form.events.pipe(map(() => ({}))), { initialValue: {} });
  private readonly attempts = signal(0);
  readonly fieldErrors = computed<FieldError[]>(() => {
    this.formEvents();
    this.attempts();
    if (!this.submitted()) return [];
    return FIELDS.flatMap(([key, label, id]) => {
      const msg = this.errorFor(key, label);
      return msg ? [{ id, message: msg }] : [];
    });
  });

  readonly membersById$ = this.members.byId$;

  constructor() {
    this.members.load();
    this.projects.load();
    if (this.data.mode === 'edit') {
      this.loadExisting(this.data.taskId);
    } else {
      this.loading.set(false);
    }
    // Changing project (create mode) loads that board's columns and titles; switchMap drops stale loads.
    this.form.controls.projectId.valueChanges
      .pipe(
        distinctUntilChanged(),
        filter(Boolean),
        switchMap((projectId) => this.api.board(projectId).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((board) => {
        this.columns.set(board.columns);
        this.boardTitles.set(board.tasks.map((t) => ({ id: t.id, title: t.title })));
        const wanted = this.data.mode === 'create' ? this.data.columnId : this.task()?.columnId;
        const current = this.form.controls.columnId.value;
        if (!board.columns.some((c) => c.id === current)) {
          this.form.controls.columnId.setValue(
            wanted && board.columns.some((c) => c.id === wanted) ? wanted : (board.columns[0]?.id ?? ''),
          );
        }
        this.form.controls.title.updateValueAndValidity();
      });
    if (this.data.mode === 'create' && this.data.projectId) {
      this.form.controls.projectId.setValue(this.data.projectId);
    }
  }

  private loadExisting(taskId: string): void {
    this.api
      .get(taskId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (task) => {
          this.task.set(task);
          this.form.reset({
            title: task.title,
            projectId: task.projectId,
            columnId: task.columnId,
            description: task.description,
            assigneeId: task.assigneeId,
            priority: task.priority,
            labels: task.labels,
            startDate: fromIsoDate(task.startDate),
            dueDate: fromIsoDate(task.dueDate),
          });
          this.form.controls.projectId.disable();
          this.loading.set(false);
          this.loadComments(task.id);
        },
        error: () => {
          this.loading.set(false);
          this.loadError.set('This task could not be loaded. It may have been deleted.');
        },
      });
  }

  private otherTitles(): string[] {
    const ownId = this.task()?.id;
    return this.boardTitles()
      .filter((t) => t.id !== ownId)
      .map((t) => t.title);
  }

  errorFor(key: FieldKey, label: string): string {
    const control = this.form.controls[key];
    if (key === 'startDate' && this.form.hasError('startAfterDue')) return errorMessage({ startAfterDue: true }, label);
    return control.invalid ? errorMessage(control.errors, label) : '';
  }

  addLabel(event: MatChipInputEvent): void {
    const value = event.value.trim().toLowerCase().slice(0, 24);
    const labels = this.form.controls.labels.value;
    if (value && !labels.includes(value) && labels.length < 8) {
      this.form.controls.labels.setValue([...labels, value]);
      this.form.controls.labels.markAsDirty();
      this.announcer.announce(`Label ${value} added.`);
    }
    event.chipInput.clear();
  }

  removeLabel(label: string): void {
    this.form.controls.labels.setValue(this.form.controls.labels.value.filter((l) => l !== label));
    this.form.controls.labels.markAsDirty();
    this.announcer.announce(`Label ${label} removed.`);
  }

  save(): void {
    this.submitted.set(true);
    this.attempts.update((n) => n + 1);
    this.formError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.form.updateValueAndValidity();
      this.focusSummary();
      return;
    }
    const v = this.form.getRawValue();
    const input = {
      title: v.title.trim(),
      description: v.description.trim(),
      assigneeId: v.assigneeId,
      priority: v.priority,
      labels: v.labels,
      startDate: asIsoDate(v.startDate),
      dueDate: asIsoDate(v.dueDate),
    };
    this.saving.set(true);
    const existing = this.task();
    const request$ = existing
      ? this.api.update(existing.id, input).pipe(
          switchMap((task) => (v.columnId !== existing.columnId ? this.api.move(task.id, v.columnId, 9999) : of(task))),
          map((task): TaskChange => ({ type: 'updated', task })),
        )
      : this.api
          .create({ ...input, projectId: v.projectId, columnId: v.columnId })
          .pipe(map((task): TaskChange => ({ type: 'created', task })));

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (change) => {
        this.saving.set(false);
        this.api.notify(change);
        this.announcer.announce(change.type === 'created' ? 'Task created.' : 'Task saved.');
        this.ref.close(change);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.applyServerErrors(err);
      },
    });
  }

  private applyServerErrors(err: unknown): void {
    const apiError = apiErrorOf(err);
    let mapped = false;
    for (const d of apiError?.details ?? []) {
      const control = this.form.get(d.path);
      if (control) {
        control.setErrors({ ...(control.errors ?? {}), server: d.message });
        control.markAsTouched();
        mapped = true;
      }
    }
    if (!mapped) {
      const offline = err instanceof HttpErrorResponse && err.status === 0;
      this.formError.set(
        offline ? 'You appear to be offline. Try again.' : (apiError?.message ?? 'The task could not be saved.'),
      );
    }
    this.focusSummary();
  }

  /** Moves focus to the error summary once it has rendered, so it is read out. */
  private focusSummary(): void {
    afterNextRender(() => this.summary()?.focusSelf(), { injector: this.injector });
  }

  deleteTask(): void {
    const task = this.task();
    if (!task) return;
    this.confirm
      .ask({
        title: 'Delete task?',
        message: `"${task.title}" and its comments will be deleted.`,
        confirm: 'Delete task',
        destructive: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => this.api.delete(task.id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        const change: TaskChange = { type: 'deleted', id: task.id, projectId: task.projectId };
        this.api.notify(change);
        this.announcer.announce('Task deleted.');
        this.ref.close(change);
      });
  }

  // Comments -------------------------------------------------------------------------------

  private loadComments(taskId: string): void {
    this.commentsLoading.set(true);
    this.api
      .comments(taskId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (c) => {
          this.comments.set(c);
          this.commentsLoading.set(false);
        },
        error: () => this.commentsLoading.set(false),
      });
  }

  addComment(): void {
    const task = this.task();
    if (!task) return;
    if (this.commentForm.invalid) {
      this.commentForm.markAllAsTouched();
      return;
    }
    this.postingComment.set(true);
    this.api
      .addComment(task.id, this.commentForm.getRawValue().body.trim())
      .pipe(
        finalize(() => this.postingComment.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (comment) => {
          this.comments.update((list) => [...list, comment]);
          this.commentForm.reset({ body: '' });
          this.announcer.announce('Comment added.');
          this.notifyCommentCount(task, 1);
        },
      });
  }

  canDeleteComment(comment: Comment): boolean {
    const user = this.auth.user;
    return !!user && (user.id === comment.authorId || user.role === 'admin');
  }

  deleteComment(comment: Comment): void {
    const task = this.task();
    if (!task) return;
    this.api
      .deleteComment(comment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.comments.update((list) => list.filter((c) => c.id !== comment.id));
        this.announcer.announce('Comment deleted.');
        this.notifyCommentCount(task, -1);
      });
  }

  private notifyCommentCount(task: Task, delta: number): void {
    const updated = { ...task, commentCount: Math.max(0, task.commentCount + delta) };
    this.task.set(updated);
    this.api.notify({ type: 'updated', task: updated });
  }

  close(): void {
    this.ref.close();
  }
}
