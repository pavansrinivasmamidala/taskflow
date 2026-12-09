import { HttpClient } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import {
  asyncScheduler,
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  Observable,
  of,
  SchedulerLike,
  shareReplay,
  startWith,
  Subject,
  switchMap,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import { quietRequest } from '../http/http-context';
import type { SearchHit } from '../models';

export interface SearchState {
  query: string;
  status: 'idle' | 'loading' | 'done' | 'error';
  results: SearchHit[];
}

export const MIN_QUERY_LENGTH = 2;
export const SEARCH_DEBOUNCE_MS = new InjectionToken<number>('SEARCH_DEBOUNCE_MS', { factory: () => 250 });
export const SEARCH_SCHEDULER = new InjectionToken<SchedulerLike>('SEARCH_SCHEDULER', {
  factory: () => asyncScheduler,
});

/**
 * The type-ahead pipeline, kept pure so it can be marble-tested:
 * trim -> debounce -> ignore repeats -> switchMap to the API (cancelling stale requests).
 */
export function createSearchStream(
  query$: Observable<string>,
  fetch: (q: string) => Observable<SearchHit[]>,
  debounceMs: number,
  scheduler: SchedulerLike = asyncScheduler,
): Observable<SearchState> {
  return query$.pipe(
    map((q) => q.trim()),
    debounceTime(debounceMs, scheduler),
    distinctUntilChanged(),
    switchMap((query): Observable<SearchState> => {
      if (query.length < MIN_QUERY_LENGTH) return of({ query, status: 'idle', results: [] });
      return fetch(query).pipe(
        map((results): SearchState => ({ query, status: 'done', results })),
        catchError(() => of<SearchState>({ query, status: 'error', results: [] })),
        startWith<SearchState>({ query, status: 'loading', results: [] }),
      );
    }),
  );
}

/** Global task search shared by the toolbar search box. */
@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly http = inject(HttpClient);
  private readonly query$ = new Subject<string>();

  readonly state$: Observable<SearchState> = createSearchStream(
    this.query$,
    (q) =>
      this.http.get<SearchHit[]>(`${environment.apiBase}/search`, {
        params: { q, limit: 8 },
        context: quietRequest(),
      }),
    inject(SEARCH_DEBOUNCE_MS),
    inject(SEARCH_SCHEDULER),
  ).pipe(
    startWith<SearchState>({ query: '', status: 'idle', results: [] }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  search(query: string): void {
    this.query$.next(query);
  }
}
