import { EnvironmentInjector, inject, Injectable } from '@angular/core';

/**
 * Shows error toasts with MatSnackBar. The snack bar (and the CDK overlay it needs) is imported
 * on first use, keeping it out of the initial bundle.
 */
@Injectable({ providedIn: 'root' })
export class Notifier {
  private readonly injector = inject(EnvironmentInjector);

  error(message: string): Promise<void> {
    return import('@angular/material/snack-bar').then(({ MatSnackBar }) => {
      this.injector.get(MatSnackBar).open(message, 'Dismiss', {
        duration: 7000,
        politeness: 'assertive',
        panelClass: 'tf-snack-error',
      });
    });
  }
}
