import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, distinctUntilChanged, finalize, map, Observable, shareReplay, tap } from 'rxjs';
import { AuthService } from '../auth/auth.service';

export type LoadStatus = 'idle' | 'loading' | 'loaded' | 'error';

interface CollectionState<T> {
  items: T[];
  status: LoadStatus;
}

/**
 * A small observable store: a BehaviorSubject holds the list, selectors are derived streams,
 * and mutations go through the API before updating state. Reset whenever the workspace changes.
 */
export abstract class CollectionStore<T extends { id: string }> {
  protected readonly auth = inject(AuthService);
  private readonly state$ = new BehaviorSubject<CollectionState<T>>({ items: [], status: 'idle' });
  private inflight: Observable<T[]> | null = null;

  readonly items$: Observable<T[]> = this.state$.pipe(
    map((s) => s.items),
    distinctUntilChanged(),
  );
  readonly status$: Observable<LoadStatus> = this.state$.pipe(
    map((s) => s.status),
    distinctUntilChanged(),
  );
  readonly byId$: Observable<Map<string, T>> = this.items$.pipe(
    map((items) => new Map(items.map((i) => [i.id, i]))),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  protected abstract fetch(): Observable<T[]>;
  protected sort(items: T[]): T[] {
    return items;
  }

  constructor() {
    this.auth.workspaceChanged$.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => {
      const wasLoaded = this.state$.value.status !== 'idle';
      this.inflight = null;
      this.state$.next({ items: [], status: 'idle' });
      if (wasLoaded && this.auth.isAuthenticated()) this.load();
    });
  }

  get snapshot(): T[] {
    return this.state$.value.items;
  }

  /** Loads once (or again with force). Safe to call from many components. */
  load(force = false): void {
    if (!force && this.state$.value.status !== 'idle' && this.state$.value.status !== 'error') return;
    this.refresh().subscribe({ error: () => undefined });
  }

  refresh(): Observable<T[]> {
    if (this.inflight) return this.inflight;
    this.patch({ status: 'loading' });
    this.inflight = this.fetch().pipe(
      tap({
        next: (items) => this.state$.next({ items: this.sort(items), status: 'loaded' }),
        error: () => this.patch({ status: 'error' }),
      }),
      finalize(() => (this.inflight = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.inflight;
  }

  protected upsert(item: T): void {
    const items = this.state$.value.items;
    const exists = items.some((i) => i.id === item.id);
    this.patch({ items: this.sort(exists ? items.map((i) => (i.id === item.id ? item : i)) : [...items, item]) });
  }

  protected remove(id: string): void {
    this.patch({ items: this.state$.value.items.filter((i) => i.id !== id) });
  }

  private patch(p: Partial<CollectionState<T>>): void {
    this.state$.next({ ...this.state$.value, ...p });
  }
}
