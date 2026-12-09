import { LiveAnnouncer } from '@angular/cdk/a11y';
import { CdkDrag, CdkDragDrop, CdkDragPlaceholder, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { AsyncPipe } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, effect, inject, Injector, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { MembersStore } from '../../core/data/members.store';
import type { Task } from '../../core/models';
import { TaskDialogService } from '../../shared/task-dialog.service';
import { BoardStore, type ColumnView } from './board.store';
import { TaskCardComponent, type MoveRequest } from './task-card.component';

@Component({
  selector: 'tf-board-page',
  imports: [
    AsyncPipe,
    RouterLink,
    CdkDropListGroup,
    CdkDropList,
    CdkDrag,
    CdkDragPlaceholder,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TaskCardComponent,
  ],
  providers: [BoardStore],
  templateUrl: './board.page.html',
  styleUrl: './board.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoardPage {
  /** Bound from the :projectId route parameter. */
  readonly projectId = input.required<string>();

  readonly store = inject(BoardStore);
  private readonly members = inject(MembersStore);
  private readonly dialogs = inject(TaskDialogService);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly injector = inject(Injector);
  private readonly title = inject(Title);
  readonly membersById$ = this.members.byId$;

  constructor() {
    this.members.load();
    effect(() => this.store.load(this.projectId()));
    this.store.project$
      .pipe(filter(Boolean), takeUntilDestroyed())
      .subscribe((p) => this.title.setTitle(`${p.name} board · TaskFlow`));
  }

  trackColumn = (_: number, c: ColumnView) => c.column.id;

  drop(event: CdkDragDrop<ColumnView, ColumnView, Task>): void {
    const sameColumn = event.previousContainer === event.container;
    if (sameColumn && event.previousIndex === event.currentIndex) return;
    this.move({ task: event.item.data, toColumnId: event.container.data.column.id, index: event.currentIndex }, false);
  }

  move(req: MoveRequest, restoreFocus = true): void {
    const board = this.store.snapshot;
    if (!board) return;
    const target = board.columns.find((c) => c.id === req.toColumnId);
    if (!target) return;
    this.store.moveTask(req.task.id, req.toColumnId, req.index).subscribe({
      next: () => {
        const after = this.store.snapshot?.tasks.filter((t) => t.columnId === req.toColumnId) ?? [];
        const position = (after.find((t) => t.id === req.task.id)?.position ?? 0) + 1;
        this.announcer.announce(
          `Moved "${req.task.title}" to ${target.name}, position ${position} of ${after.length}.`,
          'polite',
        );
      },
      error: () => this.announcer.announce(`Could not move "${req.task.title}". It is back where it was.`, 'assertive'),
    });
    if (restoreFocus) {
      // The card re-renders in its new place; put focus back on it.
      afterNextRender(() => document.getElementById(`task-${req.task.id}-title`)?.focus(), { injector: this.injector });
    }
  }

  openTask(task: Task): void {
    this.dialogs.edit(task.id).subscribe();
  }

  newTask(columnId?: string): void {
    this.dialogs.create(this.projectId(), columnId).subscribe();
  }
}
