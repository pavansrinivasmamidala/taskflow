import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { fakeSession, signInAs } from '../../../testing/fixtures';
import { AuthService } from '../auth/auth.service';
import type { Project } from '../models';
import { ProjectsStore } from './projects.store';

const project = (id: string, name = id): Project => ({
  id,
  name,
  key: id.toUpperCase(),
  description: '',
  color: '#000',
  createdAt: '',
});

describe('ProjectsStore (observable collection store)', () => {
  let store: ProjectsStore;
  let http: HttpTestingController;

  beforeEach(() => {
    signInAs('admin');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(ProjectsStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads once even when many components ask', async () => {
    store.load();
    store.load();
    http.expectOne('/api/projects').flush([project('a')]);
    store.load();
    expect(await firstValueFrom(store.items$)).toEqual([project('a')]);
    expect(await firstValueFrom(store.status$)).toBe('loaded');
  });

  it('adds created projects and removes deleted ones', async () => {
    store.load();
    http.expectOne('/api/projects').flush([project('a')]);
    store.create({ name: 'b', description: '' }).subscribe();
    http.expectOne({ method: 'POST', url: '/api/projects' }).flush(project('b'));
    expect(store.snapshot.map((p) => p.id)).toEqual(['a', 'b']);
    store.delete('a').subscribe();
    http.expectOne({ method: 'DELETE', url: '/api/projects/a' }).flush(null);
    expect(store.snapshot.map((p) => p.id)).toEqual(['b']);
    expect((await firstValueFrom(store.byId$)).has('b')).toBe(true);
  });

  it('reloads when the demo is reset', () => {
    store.load();
    http.expectOne('/api/projects').flush([project('a')]);
    TestBed.inject(AuthService).resetDemo().subscribe();
    http.expectOne('/api/sandbox/reset').flush({ sandbox: fakeSession().sandbox });
    http.expectOne('/api/projects').flush([project('seeded')]);
    expect(store.snapshot.map((p) => p.id)).toEqual(['seeded']);
  });

  it('marks errors so a later load can retry', async () => {
    store.load();
    http.expectOne('/api/projects').flush('x', { status: 400, statusText: 'Bad' });
    expect(await firstValueFrom(store.status$)).toBe('error');
    store.load();
    http.expectOne('/api/projects').flush([]);
    expect(await firstValueFrom(store.status$)).toBe('loaded');
  });
});
