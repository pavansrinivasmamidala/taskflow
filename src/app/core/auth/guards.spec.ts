import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanMatchFn,
  Route,
  Router,
  RouterStateSnapshot,
  UrlSegment,
  UrlTree,
} from '@angular/router';
import { AuthService } from './auth.service';
import { fakeSession } from '../../../testing/fixtures';
import { authGuard, guestGuard, roleGuard } from './guards';

describe('route guards', () => {
  let router: Router;

  function signIn(role: 'admin' | 'member' | null): void {
    if (role) localStorage.setItem('taskflow.session', JSON.stringify(fakeSession(role)));
    else localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    router = TestBed.inject(Router);
  }

  const run = <T>(fn: () => T): T => TestBed.runInInjectionContext(fn);
  const state = (url: string) => ({ url }) as RouterStateSnapshot;
  const segments = (path: string) => path.split('/').map((p) => new UrlSegment(p, {}));
  /** Angular 22 passes a partial route snapshot as the third canMatch argument; the guards ignore it. */
  const snapshot = {} as Parameters<CanMatchFn>[2];

  it('authGuard sends signed-out visitors to /login with a return URL', () => {
    signIn(null);
    const result = run(() => authGuard({} as ActivatedRouteSnapshot, state('/tasks'))) as UrlTree;
    expect(router.serializeUrl(result)).toBe('/login?returnUrl=%2Ftasks');
  });

  it('authGuard lets signed-in users through', () => {
    signIn('member');
    expect(run(() => authGuard({} as ActivatedRouteSnapshot, state('/tasks')))).toBe(true);
  });

  it('guestGuard keeps signed-in users away from the login page', () => {
    signIn('member');
    const result = run(() => guestGuard({} as Route, [], snapshot)) as UrlTree;
    expect(router.serializeUrl(result)).toBe('/projects');
    signIn(null);
    expect(run(() => guestGuard({} as Route, [], snapshot))).toBe(true);
  });

  it('roleGuard blocks members from admin-only routes', () => {
    signIn('member');
    const result = run(() => roleGuard('admin')({} as Route, segments('admin'), snapshot)) as UrlTree;
    expect(router.serializeUrl(result)).toBe('/forbidden');
  });

  it('roleGuard allows admins', () => {
    signIn('admin');
    expect(run(() => roleGuard('admin')({} as Route, segments('admin'), snapshot))).toBe(true);
  });

  it('roleGuard sends signed-out visitors to login', () => {
    signIn(null);
    const result = run(() => roleGuard('admin')({} as Route, segments('admin'), snapshot)) as UrlTree;
    expect(router.serializeUrl(result)).toBe('/login?returnUrl=%2Fadmin');
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
  });
});
