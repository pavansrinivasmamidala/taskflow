import { DestroyRef, inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  BehaviorSubject,
  catchError,
  distinctUntilChanged,
  filter,
  map,
  Observable,
  of,
  Subject,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { TasksApi, type TaskChange } from '../../core/data/tasks-api.service';
import type { Board, BoardColumn, Task } from '../../core/models';

export interface BoardState {
  board: Board | null;
  status: 'loading' | 'loaded' | 'error';
}

export interface ColumnView {
  column: BoardColumn;
  tasks: Task[];
}

/** Places `task` at `index` in `toColumnId`, renumbering both affected columns. */
export function applyMove(tasks: Task[], taskId: string, toColumnId: string, index: number): Task[] {
  const moving = tasks.find((t) => t.id === taskId);
  if (!moving) return tasks;
  const fromColumnId = moving.columnId;
  const ordered = (colId: string) =>
    tasks.filter((t) => t.columnId === colId && t.id !== taskId).sort((a, b) => a.position - b.position);
  const dest = ordered(toColumnId);
  dest.splice(Math.max(0, Math.min(index, dest.length)), 0, { ...moving, columnId: toColumnId });
  const renumbered = new Map<string, Task>();
  dest.forEach((t, i) => renumbered.set(t.id, { ...t, position: i }));
  if (fromColumnId !== toColumnId) ordered(fromColumnId).forEach((t, i) => renumbered.set(t.id, { ...t, position: i }));
  return tasks.map((t) => renumbered.get(t.id) ?? t);
}

/**
 * Per-board observable store, provided by the board page so it lives and dies with it.
 * Project changes flow through switchMap, so switching boards cancels stale loads.
 * Moves are optimistic and roll back if the API rejects them.
 */
@Injectable()
export class BoardStore {
  private readonly api = inject(TasksApi);
  private readonly state$ = new BehaviorSubject<BoardState>({ board: null, status: 'loading' });
  private readonly projectId$ = new Subject<string>();
  private readonly reload$ = new Subject<void>();
  private currentProjectId: string | null = null;

  readonly status$ = this.state$.pipe(
    map((s) => s.status),
    distinctUntilChanged(),
  );
  readonly board$ = this.state$.pipe(
    map((s) => s.board),
    distinctUntilChanged(),
  );
  readonly project$ = this.board$.pipe(map((b) => b?.project ?? null));
  readonly columns$: Observable<ColumnView[]> = this.board$.pipe(
    filter((b): b is Board => !!b),
    map((b) =>
      [...b.columns]
        .sort((x, y) => x.position - y.position)
        .map((column) => ({
          column,
          tasks: b.tasks.filter((t) => t.columnId === column.id).sort((x, y) => x.position - y.position),
        })),
    ),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.projectId$
      .pipe(
        distinctUntilChanged(),
        tap((id) => {
          this.currentProjectId = id;
          this.state$.next({ board: null, status: 'loading' });
        }),
        switchMap((id) => this.fetch(id)),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
    this.reload$
      .pipe(
        switchMap(() => (this.currentProjectId ? this.fetch(this.currentProjectId) : of(null))),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
    // Keep the board in sync with edits made in the task dialog or elsewhere.
    this.api.changes$.pipe(takeUntilDestroyed(destroyRef)).subscribe((change) => this.applyChange(change));
    inject(AuthService)
      .workspaceChanged$.pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => this.reload$.next());
  }

  private fetch(projectId: string): Observable<Board | null> {
    return this.api.board(projectId).pipe(
      tap((board) => this.state$.next({ board, status: 'loaded' })),
      catchError(() => {
        this.state$.next({ board: null, status: 'error' });
        return of(null);
      }),
    );
  }

  get snapshot(): Board | null {
    return this.state$.value.board;
  }

  load(projectId: string): void {
    this.projectId$.next(projectId);
  }

  reload(): void {
    this.reload$.next();
  }

  /** Optimistically moves a task, then persists. Errors roll back and are rethrown. */
  moveTask(taskId: string, toColumnId: string, index: number): Observable<Task> {
    const before = this.state$.value.board;
    if (!before) return throwError(() => new Error('Board not loaded'));
    this.setTasks(applyMove(before.tasks, taskId, toColumnId, index));
    return this.api.move(taskId, toColumnId, index).pipe(
      catchError((err: unknown) => {
        this.state$.next({ board: before, status: 'loaded' });
        return throwError(() => err);
      }),
    );
  }

  private applyChange(change: TaskChange): void {
    const board = this.state$.value.board;
    if (!board) return;
    if (change.type === 'deleted') {
      if (board.tasks.some((t) => t.id === change.id)) this.setTasks(board.tasks.filter((t) => t.id !== change.id));
      return;
    }
    if (change.task.projectId !== board.project.id) return;
    if (
      change.type === 'updated' &&
      change.task.columnId !== board.tasks.find((t) => t.id === change.task.id)?.columnId
    ) {
      // Status changed in the dialog: positions moved server-side, so refetch.
      this.reload();
      return;
    }
    const exists = board.tasks.some((t) => t.id === change.task.id);
    this.setTasks(
      exists ? board.tasks.map((t) => (t.id === change.task.id ? change.task : t)) : [...board.tasks, change.task],
    );
  }

  private setTasks(tasks: Task[]): void {
    const board = this.state$.value.board;
    if (board) this.state$.next({ board: { ...board, tasks }, status: 'loaded' });
  }
}
