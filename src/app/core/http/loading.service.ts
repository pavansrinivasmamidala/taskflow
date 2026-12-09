import { Injectable } from '@angular/core';
import { BehaviorSubject, debounceTime, distinctUntilChanged, map, Observable } from 'rxjs';

/** Counts in-flight requests; the global progress bar shows while the count is above zero. */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly active$ = new BehaviorSubject(0);

  /** Debounced so very fast requests don't flash the bar. */
  readonly loading$: Observable<boolean> = this.active$.pipe(
    map((n) => n > 0),
    distinctUntilChanged(),
    debounceTime(80),
  );

  get active(): number {
    return this.active$.value;
  }

  start(): void {
    this.active$.next(this.active$.value + 1);
  }

  stop(): void {
    this.active$.next(Math.max(0, this.active$.value - 1));
  }
}
