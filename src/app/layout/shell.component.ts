import { BreakpointObserver } from '@angular/cdk/layout';
import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, shareReplay, skip, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { HealthService } from '../core/data/health.service';
import { ThemeService, type ThemePreference } from '../core/theme.service';
import { registerIcons } from '../core/icons';
import { AvatarComponent } from '../shared/avatar.component';
import { FORM_FIELD_DEFAULTS } from '../shared/form-defaults';
import { ConfirmService } from '../shared/confirm.service';
import { SearchBoxComponent } from './search-box.component';

@Component({
  selector: 'tf-shell',
  imports: [
    AsyncPipe,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatSidenavModule,
    MatListModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatDividerModule,
    AvatarComponent,
    SearchBoxComponent,
  ],
  providers: [FORM_FIELD_DEFAULTS],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly nonPersistent$ = inject(HealthService).nonPersistent$;
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly sidenav = viewChild.required(MatSidenav);
  readonly env = environment;

  readonly compact$ = inject(BreakpointObserver)
    .observe('(max-width: 959px)')
    .pipe(
      map((r) => r.matches),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

  readonly themes: Array<{ value: ThemePreference; label: string }> = [
    { value: 'system', label: 'Match system' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];

  constructor() {
    registerIcons();
    const destroyRef = inject(DestroyRef);
    // Pick up role changes made by an admin since this session started.
    this.auth
      .refreshUser()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({ error: () => undefined });

    // After in-app navigation, move focus to the new page's heading so screen readers announce it.
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        skip(1),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(() => {
        if (this.sidenav().mode === 'over') void this.sidenav().close();
        setTimeout(() => this.focusHeading(), 0);
      });
  }

  focusMain(event: Event): void {
    event.preventDefault();
    this.focusHeading();
  }

  private focusHeading(): void {
    const main = this.main().nativeElement;
    const h1 = main.querySelector<HTMLElement>('h1');
    (h1 ?? main).focus({ preventScroll: false });
  }

  resetDemo(): void {
    this.confirm
      .ask({
        title: 'Reset the demo?',
        message: 'All projects, tasks, comments and members in your sandbox go back to the original sample data.',
        confirm: 'Reset demo',
        destructive: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => this.auth.resetDemo()),
      )
      .subscribe(() => {
        this.snackBar.open('Demo data was reset.', 'OK', { duration: 4000 });
        void this.router.navigateByUrl('/projects');
      });
  }

  signOut(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
