import { ChangeDetectionStrategy, Component, ElementRef, input, viewChild } from '@angular/core';

export interface FieldError {
  id: string;
  message: string;
}

/**
 * Lists form errors after a failed submit. role="alert" makes screen readers announce it,
 * and each entry links to its field.
 */
@Component({
  selector: 'tf-error-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (errors().length) {
      <div class="tf-error-summary" role="alert" #box tabindex="-1" aria-labelledby="error-summary-title">
        <h3 id="error-summary-title">
          {{ errors().length === 1 ? 'There is a problem' : 'There are ' + errors().length + ' problems' }}
        </h3>
        <ul>
          @for (e of errors(); track e.id) {
            <li>
              <a [href]="'#' + e.id" (click)="focus($event, e.id)">{{ e.message }}</a>
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    .tf-error-summary {
      border: 2px solid var(--mat-sys-error);
      border-radius: 12px;
      padding: 12px 16px;
      margin-block-end: 16px;
      color: var(--mat-sys-on-surface);
      background: var(--mat-sys-surface-container-low);
    }
    h3 {
      margin: 0 0 4px;
      font: var(--mat-sys-title-small);
      color: var(--mat-sys-error);
    }
    ul {
      margin: 0;
      padding-inline-start: 20px;
    }
    a {
      color: var(--mat-sys-error);
    }
  `,
})
export class ErrorSummaryComponent {
  readonly errors = input.required<FieldError[]>();
  private readonly box = viewChild<ElementRef<HTMLElement>>('box');

  focus(event: Event, id: string): void {
    event.preventDefault();
    const el = document.getElementById(id);
    el?.focus();
    el?.scrollIntoView({ block: 'center' });
  }

  focusSelf(): void {
    this.box()?.nativeElement.focus();
  }
}
