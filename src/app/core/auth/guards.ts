import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import type { Role } from '../models';
import { AuthService } from './auth.service';

/** Signed-in users only; everyone else goes to /login and comes back afterwards. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated()) return true;
  return inject(Router).createUrlTree(['/login'], {
    queryParams: state.url && state.url !== '/' ? { returnUrl: state.url } : {},
  });
};

/** The login page is for signed-out visitors. */
export const guestGuard: CanMatchFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).createUrlTree(['/projects']) : true;
};

/**
 * Role gate used with canMatch, so the lazy chunk for a forbidden area is never downloaded.
 * The API enforces the same rule; this keeps the UI honest.
 */
export function roleGuard(...roles: Role[]): CanMatchFn {
  return (_route, segments) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const user = auth.user;
    if (!auth.isAuthenticated() || !user) {
      return router.createUrlTree(['/login'], {
        queryParams: { returnUrl: `/${segments.map((s) => s.path).join('/')}` },
      });
    }
    return roles.includes(user.role) ? true : router.createUrlTree(['/forbidden']);
  };
}
