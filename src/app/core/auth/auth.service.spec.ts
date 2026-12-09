import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { fakeSession } from '../../../testing/fixtures';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts signed out', async () => {
    expect(service.isAuthenticated()).toBe(false);
    expect(await firstValueFrom(service.user$)).toBeNull();
  });

  it('signs in as a demo role, stores the session and exposes the role', async () => {
    const done = firstValueFrom(service.loginAsDemo('member'));
    const req = http.expectOne('/api/auth/demo');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ role: 'member' });
    req.flush(fakeSession('member'));
    await done;

    expect(service.isAuthenticated()).toBe(true);
    expect(service.token).toBe('token-member');
    expect(await firstValueFrom(service.isAdmin$)).toBe(false);
    expect(JSON.parse(localStorage.getItem('taskflow.session')!).user.id).toBe('mem_member');
  });

  it('treats an expired sandbox as signed out', () => {
    const s = fakeSession();
    s.sandbox.expiresAt = new Date(Date.now() - 1000).toISOString();
    localStorage.setItem('taskflow.session', JSON.stringify(s));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
  });

  it('refreshes the user (role changes made by an admin)', async () => {
    const login = firstValueFrom(service.loginAsDemo('member'));
    http.expectOne('/api/auth/demo').flush(fakeSession('member'));
    await login;
    const refreshed = firstValueFrom(service.refreshUser());
    http
      .expectOne('/api/auth/me')
      .flush({ user: { ...fakeSession('member').user, role: 'admin' }, sandbox: fakeSession().sandbox });
    await refreshed;
    expect(service.isAdmin).toBe(true);
  });

  it('emits workspaceChanged$ on reset and when the sandbox changes', async () => {
    const events: number[] = [];
    service.workspaceChanged$.subscribe(() => events.push(1));
    const login = firstValueFrom(service.loginAsDemo('admin'));
    http.expectOne('/api/auth/demo').flush(fakeSession('admin', 'sbx-a'));
    await login;
    const reset = firstValueFrom(service.resetDemo());
    http.expectOne('/api/sandbox/reset').flush({ sandbox: fakeSession('admin', 'sbx-a').sandbox });
    await reset;
    expect(events.length).toBe(2);
  });

  it('logout clears everything', () => {
    localStorage.setItem('taskflow.session', JSON.stringify(fakeSession()));
    service.logout();
    expect(service.session).toBeNull();
    expect(localStorage.getItem('taskflow.session')).toBeNull();
  });
});
