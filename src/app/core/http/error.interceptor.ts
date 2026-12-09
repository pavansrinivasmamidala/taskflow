import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, retry, throwError, timer } from 'rxjs';
import { apiErrorOf } from '../models';
import { SILENT_ERRORS } from './http-context';
import { Notifier } from './notifier.service';

export const RETRY_DELAY_MS = 400;

/** Network failures and 5xx responses are worth one more try; 4xx are not. */
export function isRetryable(err: unknown): boolean {
  return err instanceof HttpErrorResponse && (err.status === 0 || err.status >= 500);
}

export function messageFor(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'You appear to be offline. Check your connection and try again.';
    const api = apiErrorOf(err);
    if (api) return api.message;
    if (err.status >= 500) return 'The server had a problem. Please try again.';
  }
  return 'Something went wrong. Please try again.';
}

/**
 * Retries idempotent GETs once, then reports failures in a MatSnackBar (announced by screen
 * readers). 401s are left to the auth interceptor; callers can opt out with SILENT_ERRORS.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notifier = inject(Notifier);
  const idempotent = req.method === 'GET' || req.method === 'HEAD';
  const request$ = idempotent
    ? next(req).pipe(
        retry({
          count: 1,
          delay: (err: unknown) => (isRetryable(err) ? timer(RETRY_DELAY_MS) : throwError(() => err)),
        }),
      )
    : next(req);

  return request$.pipe(
    catchError((err: unknown) => {
      const status = err instanceof HttpErrorResponse ? err.status : -1;
      if (status !== 401 && !req.context.get(SILENT_ERRORS)) {
        void notifier.error(messageFor(err));
      }
      return throwError(() => err);
    }),
  );
};
