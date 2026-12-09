import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { signInAs } from '../../../testing/fixtures';
import { AuthService } from '../auth/auth.service';
import { authInterceptor } from './auth.interceptor';
import { errorInterceptor, isRetryable, messageFor, RETRY_DELAY_MS } from './error.interceptor';
import { SILENT_ERRORS, SKIP_LOADING } from './http-context';
import { loadingInterceptor } from './loading.interceptor';
import { LoadingService } from './loading.service';
import { Notifier } from './notifier.service';
import { HttpErrorResponse } from '@angular/common/http';

describe('HTTP interceptors', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let notifier: { error: jest.Mock };
  let router: Router;

  function setup(role: 'admin' | 'member' | null = 'member') {
    signInAs(role);
    notifier = { error: jest.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([loadingInterceptor, authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: Notifier, useValue: notifier },
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  }

  afterEach(() => {
    ctrl.verify();
    jest.useRealTimers();
    localStorage.clear();
  });

  describe('authInterceptor', () => {
    it('attaches the JWT to API requests', () => {
      setup('member');
      http.get('/api/projects').subscribe();
      expect(ctrl.expectOne('/api/projects').request.headers.get('Authorization')).toBe('Bearer token-member');
    });

    it('does not send the token to the login endpoint or other origins', () => {
      setup('member');
      http.post('/api/auth/demo', {}).subscribe();
      http.get('https://example.com/data').subscribe();
      expect(ctrl.expectOne('/api/auth/demo').request.headers.has('Authorization')).toBe(false);
      expect(ctrl.expectOne('https://example.com/data').request.headers.has('Authorization')).toBe(false);
    });

    it('on 401 clears the session and redirects to login', () => {
      setup('member');
      const navigate = jest.spyOn(router, 'navigate').mockResolvedValue(true);
      http.get('/api/projects').subscribe({ error: () => undefined });
      ctrl
        .expectOne('/api/projects')
        .flush({ error: { code: 'UNAUTHENTICATED', message: 'x' } }, { status: 401, statusText: 'Unauthorized' });
      expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
      expect(navigate).toHaveBeenCalledWith(
        ['/login'],
        expect.objectContaining({ queryParams: expect.objectContaining({ reason: 'expired' }) }),
      );
      expect(notifier.error).not.toHaveBeenCalled();
    });
  });

  describe('errorInterceptor', () => {
    it('retries a failed GET once, then succeeds without a toast', () => {
      jest.useFakeTimers();
      setup();
      let result: unknown;
      http.get('/api/tasks').subscribe((r) => (result = r));
      ctrl.expectOne('/api/tasks').flush('down', { status: 503, statusText: 'Unavailable' });
      jest.advanceTimersByTime(RETRY_DELAY_MS);
      ctrl.expectOne('/api/tasks').flush([{ id: 't1' }]);
      expect(result).toEqual([{ id: 't1' }]);
      expect(notifier.error).not.toHaveBeenCalled();
    });

    it('shows the API error message after the retry also fails', () => {
      jest.useFakeTimers();
      setup();
      http.get('/api/tasks').subscribe({ error: () => undefined });
      ctrl.expectOne('/api/tasks').flush('down', { status: 500, statusText: 'Error' });
      jest.advanceTimersByTime(RETRY_DELAY_MS);
      ctrl
        .expectOne('/api/tasks')
        .flush({ error: { code: 'INTERNAL', message: 'Database is napping' } }, { status: 500, statusText: 'Error' });
      expect(notifier.error).toHaveBeenCalledWith('Database is napping');
    });

    it('never retries non-idempotent requests', () => {
      setup();
      http.post('/api/tasks', {}).subscribe({ error: () => undefined });
      ctrl.expectOne('/api/tasks').flush('down', { status: 503, statusText: 'Unavailable' });
      ctrl.expectNone('/api/tasks');
      expect(notifier.error).toHaveBeenCalledTimes(1);
    });

    it('does not retry 4xx errors', () => {
      setup();
      http.get('/api/tasks/missing').subscribe({ error: () => undefined });
      ctrl
        .expectOne('/api/tasks/missing')
        .flush({ error: { code: 'NOT_FOUND', message: 'Task not found.' } }, { status: 404, statusText: 'Not Found' });
      ctrl.expectNone('/api/tasks/missing');
      expect(notifier.error).toHaveBeenCalledWith('Task not found.');
    });

    it('stays quiet when the caller handles errors inline', () => {
      setup();
      http
        .post('/api/tasks', {}, { context: new HttpContext().set(SILENT_ERRORS, true) })
        .subscribe({ error: () => undefined });
      ctrl
        .expectOne('/api/tasks')
        .flush({ error: { code: 'CONFLICT', message: 'dup' } }, { status: 409, statusText: 'Conflict' });
      expect(notifier.error).not.toHaveBeenCalled();
    });

    it('classifies errors and writes friendly messages', () => {
      expect(isRetryable(new HttpErrorResponse({ status: 0 }))).toBe(true);
      expect(isRetryable(new HttpErrorResponse({ status: 502 }))).toBe(true);
      expect(isRetryable(new HttpErrorResponse({ status: 409 }))).toBe(false);
      expect(messageFor(new HttpErrorResponse({ status: 0 }))).toMatch(/offline/);
      expect(messageFor(new Error('x'))).toMatch(/Something went wrong/);
    });
  });

  describe('loadingInterceptor', () => {
    it('counts in-flight requests', () => {
      setup();
      const loading = TestBed.inject(LoadingService);
      http.get('/api/a').subscribe();
      http.get('/api/b').subscribe();
      expect(loading.active).toBe(2);
      ctrl.expectOne('/api/a').flush({});
      expect(loading.active).toBe(1);
      ctrl.expectOne('/api/b').flush({});
      expect(loading.active).toBe(0);
    });

    it('skips requests that opt out', () => {
      setup();
      const loading = TestBed.inject(LoadingService);
      http.get('/api/search', { context: new HttpContext().set(SKIP_LOADING, true) }).subscribe();
      expect(loading.active).toBe(0);
      ctrl.expectOne('/api/search').flush([]);
    });
  });
});
