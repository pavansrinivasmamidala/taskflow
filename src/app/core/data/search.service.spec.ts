import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable, throwError } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';
import type { SearchHit } from '../models';
import { createSearchStream, SEARCH_DEBOUNCE_MS, SearchService, type SearchState } from './search.service';

const hit = (id: string): SearchHit => ({
  id,
  title: `Task ${id}`,
  projectId: 'p',
  projectName: 'P',
  columnName: 'To do',
  assigneeId: null,
  priority: 'low',
});

describe('createSearchStream (marble tests)', () => {
  let scheduler: TestScheduler;
  beforeEach(() => {
    scheduler = new TestScheduler((actual, expected) => expect(actual).toEqual(expected));
  });

  it('debounces typing and only searches the settled query', () => {
    scheduler.run(({ cold, hot, expectObservable }) => {
      const query$ = hot('-a-b-c---------|', { a: 'la', b: 'lau', c: 'laun' });
      const calls: string[] = [];
      const fetch = (q: string): Observable<SearchHit[]> => {
        calls.push(q);
        return cold('--r|', { r: [hit('1')] });
      };
      const expected = '---------l-d---|';
      expectObservable(createSearchStream(query$, fetch, 4)).toBe(expected, {
        l: { query: 'laun', status: 'loading', results: [] } satisfies SearchState,
        d: { query: 'laun', status: 'done', results: [hit('1')] } satisfies SearchState,
      });
      scheduler.flush();
      expect(calls).toEqual(['laun']);
    });
  });

  it('ignores repeats after trimming (distinctUntilChanged)', () => {
    scheduler.run(({ cold, hot, expectObservable }) => {
      const query$ = hot('-a----b----|', { a: 'api', b: ' api ' });
      const fetch = () => cold('-r|', { r: [] as SearchHit[] });
      expectObservable(createSearchStream(query$, fetch, 2)).toBe('---lr------|', {
        l: { query: 'api', status: 'loading', results: [] },
        r: { query: 'api', status: 'done', results: [] },
      });
    });
  });

  it('cancels a slow request when a newer query arrives (switchMap)', () => {
    scheduler.run(({ cold, hot, expectObservable, expectSubscriptions }) => {
      const query$ = hot('-a---b-------|', { a: 'design', b: 'deploy' });
      const slow = cold('-----x|', { x: [hit('old')] });
      const fast = cold('-y|', { y: [hit('new')] });
      const fetch = (q: string) => (q === 'design' ? slow : fast);
      expectObservable(createSearchStream(query$, fetch, 1)).toBe('--l---ln-----|', {
        l: expect.objectContaining({ status: 'loading' }),
        n: { query: 'deploy', status: 'done', results: [hit('new')] },
      });
      expectSubscriptions(slow.subscriptions).toBe('--^---!');
    });
  });

  it('returns idle for queries shorter than two characters without calling the API', () => {
    scheduler.run(({ hot, expectObservable }) => {
      const query$ = hot('-a-|', { a: 'x' });
      const fetch = jest.fn();
      expectObservable(createSearchStream(query$, fetch, 1)).toBe('--i|', {
        i: { query: 'x', status: 'idle', results: [] },
      });
      scheduler.flush();
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  it('turns API errors into an error state and keeps listening', () => {
    scheduler.run(({ cold, hot, expectObservable }) => {
      const query$ = hot('-a---b--|', { a: 'boom', b: 'fine' });
      const fetch = (q: string) => (q === 'boom' ? throwError(() => new Error('500')) : cold('-r|', { r: [hit('2')] }));
      expectObservable(createSearchStream(query$, fetch, 1)).toBe('--(le)lr|', {
        l: expect.objectContaining({ status: 'loading' }),
        e: { query: 'boom', status: 'error', results: [] },
        r: { query: 'fine', status: 'done', results: [hit('2')] },
      });
    });
  });
});

describe('SearchService', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: SEARCH_DEBOUNCE_MS, useValue: 100 }],
    });
  });
  afterEach(() => jest.useRealTimers());

  it('queries /api/search with the debounced term and exposes results', () => {
    const service = TestBed.inject(SearchService);
    const http = TestBed.inject(HttpTestingController);
    const states: SearchState[] = [];
    const sub = service.state$.subscribe((s) => states.push(s));

    service.search('lau');
    service.search('launch');
    jest.advanceTimersByTime(100);

    const req = http.expectOne((r) => r.url === '/api/search');
    expect(req.request.params.get('q')).toBe('launch');
    expect(req.request.params.get('limit')).toBe('8');
    req.flush([hit('9')]);

    expect(states.map((s) => s.status)).toEqual(['idle', 'loading', 'done']);
    expect(states.at(-1)?.results).toEqual([hit('9')]);
    sub.unsubscribe();
    http.verify();
  });
});
