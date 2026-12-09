import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

/** Shared page for "admins only" and "not found" (route data provides the copy). */
@Component({
  selector: 'tf-status-page',
  imports: [MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="status">
      <p class="code" aria-hidden="true">{{ code() }}</p>
      <h1 tabindex="-1">{{ heading() }}</h1>
      <p>{{ message() }}</p>
      <a mat-flat-button routerLink="/projects">Go to projects</a>
    </div>
  `,
  styles: `
    .status {
      max-inline-size: 560px;
      margin: 10vh auto;
      text-align: center;
      padding-inline: 16px;
    }
    .code {
      font: 600 14px/1 var(--tf-font-mono);
      letter-spacing: 0.1em;
      color: var(--mat-sys-on-surface-variant);
    }
    h1 {
      font: var(--mat-sys-headline-medium);
    }
    p {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class StatusPage {
  readonly code = input('404');
  readonly heading = input('Page not found');
  readonly message = input("We couldn't find that page.");
}
