import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PRIORITY_LABELS, type Priority } from '../core/models';

/** Priority is shown as text plus a shape, never by colour alone. */
@Component({
  selector: 'tf-priority',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="priority" [attr.data-priority]="priority()"
    ><span class="dot" aria-hidden="true"></span>{{ label() }}</span
  >`,
  styles: `
    .priority {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
    }
    .dot {
      inline-size: 8px;
      block-size: 8px;
      border-radius: 2px;
      background: var(--tf-priority-low);
    }
    [data-priority='medium'] .dot {
      background: var(--tf-priority-medium);
      border-radius: 50%;
    }
    [data-priority='high'] .dot {
      background: var(--tf-priority-high);
      transform: rotate(45deg);
    }
    [data-priority='urgent'] .dot {
      background: var(--tf-priority-urgent);
      inline-size: 10px;
      block-size: 10px;
      clip-path: polygon(50% 0, 100% 100%, 0 100%);
      border-radius: 0;
    }
    [data-priority='urgent'] {
      color: var(--tf-priority-urgent-text);
      font-weight: 600;
    }
  `,
})
export class PriorityBadgeComponent {
  readonly priority = input.required<Priority>();
  readonly label = computed(() => PRIORITY_LABELS[this.priority()]);
}
