import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter, Router } from '@angular/router';
import { fakeSession } from '../../../testing/fixtures';
import { LoginPage } from './login.page';

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
      ],
    });
    fixture = TestBed.createComponent(LoginPage);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    jest.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();
    http
      .expectOne('/api/health')
      .flush({ ok: true, storage: 'memory', persistent: false, production: true, jwtConfigured: true });
    await fixture.whenStable();
  });

  const buttons = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];

  it('offers both demo roles with descriptions', () => {
    const labels = buttons().map((b) => b.textContent!.trim());
    expect(labels).toEqual(['Continue as demo admin', 'Continue as demo member']);
    expect(buttons()[0]!.getAttribute('aria-describedby')).toBe('admin-desc');
  });

  it('warns when the deployment has no database', () => {
    expect(fixture.nativeElement.textContent).toContain("demo edits won't persist");
  });

  it('signs in as the demo member and goes to the return URL', async () => {
    fixture.componentRef.setInput('returnUrl', '/dashboard');
    buttons()[1]!.click();
    http.expectOne('/api/auth/demo').flush(fakeSession('member'));
    await fixture.whenStable();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('ignores off-site return URLs', async () => {
    fixture.componentRef.setInput('returnUrl', '//evil.example');
    buttons()[0]!.click();
    http.expectOne('/api/auth/demo').flush(fakeSession('admin'));
    await fixture.whenStable();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/projects');
  });

  it('shows the API error in an alert', async () => {
    buttons()[0]!.click();
    http
      .expectOne('/api/auth/demo')
      .flush({ error: { code: 'CONFIG_ERROR', message: 'JWT_SECRET missing' } }, { status: 500, statusText: 'x' });
    fixture.detectChanges();
    await fixture.whenStable();
    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('JWT_SECRET missing');
  });
});
