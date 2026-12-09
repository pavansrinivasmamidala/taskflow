import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

const isApi = (url: string) => url.startsWith(`${environment.apiBase}/`);
const isLogin = (url: string) => url.startsWith(`${environment.apiBase}/auth/demo`);

/**
 * Attaches the JWT to API calls. A 401 means the session is gone (expired, sandbox reset
 * elsewhere, or a forged token): clear it and send the user to the login page.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token;
  const authed =
    token && isApi(req.url) && !isLogin(req.url)
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(authed).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && isApi(req.url) && !isLogin(req.url)) {
        auth.clearSession();
        const returnUrl = router.routerState.snapshot.url;
        void router.navigate(['/login'], {
          queryParams: { reason: 'expired', ...(returnUrl && returnUrl !== '/login' ? { returnUrl } : {}) },
        });
      }
      return throwError(() => err);
    }),
  );
};
