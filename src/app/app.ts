import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, take } from 'rxjs';
import { MatProgressBar } from '@angular/material/progress-bar';
import { NavigationCancel, NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';
import { LoadingService } from './core/http/loading.service';
import { ThemeService } from './core/theme.service';

@Component({
  selector: 'tf-root',
  imports: [RouterOutlet, AsyncPipe, MatProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- The progress bar is deferred so Material stays out of the initial bundle. -->
    @defer (on idle) {
      @if (loading$ | async) {
        <!-- Visual cue only: pages announce their own loading states in context. -->
        <mat-progress-bar class="global-progress" mode="indeterminate" aria-hidden="true" />
      }
    }
    @if (!firstRouteDone()) {
      <!-- Same splash as index.html, kept until the first lazy route has rendered. -->
      <main class="tf-splash" aria-busy="true">
        <svg class="tf-splash-logo" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
          <rect x="2" y="2" width="28" height="28" rx="8" />
          <rect x="8" y="8" width="5" height="16" rx="2" class="col" />
          <rect x="15" y="8" width="5" height="10" rx="2" class="col" />
          <rect x="22" y="8" width="3" height="6" rx="1.5" class="col" />
        </svg>
        <p>Loading TaskFlow…</p>
      </main>
    }
    <router-outlet />
  `,
  styles: `
    .global-progress {
      position: fixed;
      inset-block-start: 0;
      inset-inline: 0;
      z-index: 1100;
    }
  `,
})
export class App {
  readonly loading$ = inject(LoadingService).loading$;
  readonly firstRouteDone = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError),
      take(1),
      map(() => true),
    ),
    { initialValue: false },
  );

  constructor() {
    inject(ThemeService); // applies the saved theme
  }
}
