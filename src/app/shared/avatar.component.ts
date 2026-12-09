import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Member } from '../core/models';

/** Initials avatar. Decorative by default; the name is always shown or labelled nearby. */
@Component({
  selector: 'tf-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span
    class="avatar"
    [style.background]="member()?.color ?? null"
    [class.empty]="!member()"
    [class.small]="size() === 'small'"
    aria-hidden="true"
    >{{ initials() }}</span
  >`,
  styles: `
    :host {
      display: inline-flex;
    }
    .avatar {
      display: inline-grid;
      place-items: center;
      inline-size: 32px;
      block-size: 32px;
      border-radius: 50%;
      font: 600 12px/1 var(--tf-font);
      color: #fff;
      letter-spacing: 0.02em;
      flex: none;
    }
    .avatar.small {
      inline-size: 24px;
      block-size: 24px;
      font-size: 10px;
    }
    .avatar.empty {
      background: var(--mat-sys-surface-container-highest);
      color: var(--mat-sys-on-surface-variant);
      border: 1px dashed var(--mat-sys-outline);
    }
  `,
})
export class AvatarComponent {
  readonly member = input<Member | null | undefined>(null);
  readonly size = input<'small' | 'normal'>('normal');
  readonly initials = computed(() => {
    const name = this.member()?.name;
    if (!name) return '?';
    const parts = name.split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase();
  });
}
