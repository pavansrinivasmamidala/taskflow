import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { formatDate, isOverdue, todayIso } from '../../core/dates';
import type { BoardColumn, Member, Task } from '../../core/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { PriorityBadgeComponent } from '../../shared/priority-badge.component';

export interface MoveRequest {
  task: Task;
  toColumnId: string;
  index: number;
}

/**
 * A Kanban card. Mouse and touch users drag it (cdkDrag on the parent list item); keyboard and
 * screen-reader users use the "Move" menu or Alt + arrow keys while focus is on the card.
 */
@Component({
  selector: 'tf-task-card',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, AvatarComponent, PriorityBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = task();
    <article class="card" [attr.aria-labelledby]="'task-' + t.id + '-title'">
      <div class="top">
        <tf-priority [priority]="t.priority" />
        <button
          mat-icon-button
          class="move"
          type="button"
          [matMenuTriggerFor]="moveMenu"
          [attr.aria-label]="'Move ' + t.title"
          [attr.data-testid]="'move-' + t.id"
        >
          <mat-icon svgIcon="move_item" />
        </button>
      </div>
      <h3 class="title">
        <button
          type="button"
          class="title-btn"
          [id]="'task-' + t.id + '-title'"
          (click)="open.emit(t)"
          [attr.aria-describedby]="'task-' + t.id + '-meta board-kbd-hint'"
        >
          {{ t.title }}
        </button>
      </h3>
      @if (t.labels.length) {
        <ul class="labels" aria-label="Labels">
          @for (l of t.labels; track l) {
            <li>{{ l }}</li>
          }
        </ul>
      }
      <div class="meta" [id]="'task-' + t.id + '-meta'">
        @if (t.dueDate) {
          <span class="due" [class.overdue]="overdue()">
            <mat-icon svgIcon="event" />
            <span>{{ overdue() ? 'Overdue · ' : 'Due ' }}{{ due() }}</span>
          </span>
        }
        @if (t.commentCount) {
          <span class="comments"
            ><mat-icon svgIcon="chat_bubble" /><span
              >{{ t.commentCount
              }}<span class="cdk-visually-hidden"> {{ t.commentCount === 1 ? 'comment' : 'comments' }}</span></span
            ></span
          >
        }
        <span class="assignee">
          <tf-avatar [member]="assignee()" size="small" />
          <span class="cdk-visually-hidden">{{ assignee() ? 'Assigned to ' + assignee()!.name : 'Unassigned' }}</span>
        </span>
      </div>
    </article>

    <mat-menu #moveMenu="matMenu" [ariaLabel]="'Move ' + t.title">
      @for (c of columns(); track c.id) {
        @if (c.id !== t.columnId) {
          <button mat-menu-item (click)="moveTo(c.id, 99999)">Move to {{ c.name }}</button>
        }
      }
      <button mat-menu-item [disabled]="index() === 0" (click)="moveBy(-1)">Move up</button>
      <button mat-menu-item [disabled]="index() >= columnSize() - 1" (click)="moveBy(1)">Move down</button>
      <button mat-menu-item [disabled]="index() === 0" (click)="moveTo(t.columnId, 0)">Move to top</button>
    </mat-menu>
  `,
  styleUrl: './task-card.component.scss',
  // Keyboard moves work while focus is anywhere inside the card (title or Move button).
  host: { '(keydown)': 'onKeydown($event)' },
})
export class TaskCardComponent {
  readonly task = input.required<Task>();
  readonly columns = input.required<BoardColumn[]>();
  readonly members = input<Map<string, Member> | null>(null);
  readonly index = input.required<number>();
  readonly columnSize = input.required<number>();
  readonly done = input(false);

  readonly open = output<Task>();
  readonly move = output<MoveRequest>();

  readonly assignee = computed(() => {
    const id = this.task().assigneeId;
    return id ? (this.members()?.get(id) ?? null) : null;
  });
  readonly due = computed(() => formatDate(this.task().dueDate));
  readonly overdue = computed(() => isOverdue(this.task().dueDate, this.done(), todayIso()));

  moveTo(toColumnId: string, index: number): void {
    this.move.emit({ task: this.task(), toColumnId, index });
  }

  moveBy(delta: number): void {
    const target = this.index() + delta;
    if (target < 0 || target >= this.columnSize()) return;
    this.moveTo(this.task().columnId, target);
  }

  /** Alt + ArrowLeft/Right moves between columns; Alt + ArrowUp/Down reorders. */
  onKeydown(event: KeyboardEvent): void {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    const cols = [...this.columns()].sort((a, b) => a.position - b.position);
    const colIndex = cols.findIndex((c) => c.id === this.task().columnId);
    let handled = true;
    switch (event.key) {
      case 'ArrowUp':
        this.moveBy(-1);
        break;
      case 'ArrowDown':
        this.moveBy(1);
        break;
      case 'ArrowLeft':
        if (colIndex > 0) this.moveTo(cols[colIndex - 1]!.id, this.index());
        break;
      case 'ArrowRight':
        if (colIndex < cols.length - 1) this.moveTo(cols[colIndex + 1]!.id, this.index());
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  }
}
