import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { HealthService } from '../../core/data/health.service';
import { registerIcons } from '../../core/icons';
import { apiErrorOf, type Role } from '../../core/models';

@Component({
  selector: 'tf-login-page',
  imports: [AsyncPipe, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  /** Query params bound by the router. */
  readonly returnUrl = input<string>();
  readonly reason = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly health = inject(HealthService);
  readonly env = environment;
  readonly pending = signal<Role | null>(null);
  readonly error = signal<string | null>(null);

  constructor() {
    registerIcons();
  }

  signIn(role: Role): void {
    this.pending.set(role);
    this.error.set(null);
    this.auth.loginAsDemo(role).subscribe({
      next: () => {
        const target = this.returnUrl();
        void this.router.navigateByUrl(
          target && target.startsWith('/') && !target.startsWith('//') ? target : '/projects',
        );
      },
      error: (err: unknown) => {
        this.pending.set(null);
        this.error.set(apiErrorOf(err)?.message ?? 'Sign-in failed. Check your connection and try again.');
      },
    });
  }
}
