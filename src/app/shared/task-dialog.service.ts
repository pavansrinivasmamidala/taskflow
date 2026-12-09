import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { from, Observable, switchMap } from 'rxjs';
import type { TaskChange } from '../core/data/tasks-api.service';

export type TaskDialogData =
  { mode: 'edit'; taskId: string } | { mode: 'create'; projectId?: string; columnId?: string };

/**
 * Opens the task detail dialog. The dialog lives in the lazy `tasks` feature and is imported
 * on first use, so boards, search and the dashboard can open it without bundling it eagerly.
 */
@Injectable({ providedIn: 'root' })
export class TaskDialogService {
  private readonly dialog = inject(MatDialog);

  open(data: TaskDialogData): Observable<TaskChange | undefined> {
    return from(import('../features/tasks/task-dialog.component')).pipe(
      switchMap(({ TaskDialogComponent }) =>
        this.dialog
          .open<InstanceType<typeof TaskDialogComponent>, TaskDialogData, TaskChange>(TaskDialogComponent, {
            data,
            width: '760px',
            maxWidth: '100vw',
            autoFocus: data.mode === 'create' ? '#task-title' : 'dialog',
            restoreFocus: true,
            panelClass: 'tf-task-dialog',
          })
          .afterClosed(),
      ),
    );
  }

  edit(taskId: string): Observable<TaskChange | undefined> {
    return this.open({ mode: 'edit', taskId });
  }

  create(projectId?: string, columnId?: string): Observable<TaskChange | undefined> {
    return this.open({ mode: 'create', projectId, columnId });
  }
}
