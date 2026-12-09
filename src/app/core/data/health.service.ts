import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { quietRequest } from '../http/http-context';
import type { Health } from '../models';

/** Storage mode of the API, used to warn when demo edits will not persist. */
@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  readonly health$: Observable<Health | null> = this.http
    .get<Health>(`${environment.apiBase}/health`, { context: quietRequest() })
    .pipe(
      catchError(() => of(null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

  /** True in production when DATABASE_URL is missing and the API falls back to memory. */
  readonly nonPersistent$ = this.health$.pipe(map((h) => !!h && h.production && !h.persistent));
}
