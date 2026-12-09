import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { BehaviorSubject, distinctUntilChanged, map, merge, Observable, skip, Subject, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { silentErrors } from '../http/http-context';
import type { Member, Role, Sandbox, Session } from '../models';
import { SessionStorage } from './session-storage';

/**
 * Holds the signed-in demo session as an observable store. The JWT carries the visitor's
 * sandbox id; the API also keeps the sandbox in an httpOnly cookie across sign-ins.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(SessionStorage);
  private readonly session$$ = new BehaviorSubject<Session | null>(this.storage.read());
  private readonly reset$$ = new Subject<void>();

  readonly session$ = this.session$$.asObservable();
  readonly user$: Observable<Member | null> = this.session$.pipe(
    map((s) => s?.user ?? null),
    distinctUntilChanged((a, b) => a?.id === b?.id && a?.role === b?.role && a?.name === b?.name),
  );
  readonly isAdmin$ = this.user$.pipe(
    map((u) => u?.role === 'admin'),
    distinctUntilChanged(),
  );
  /** Emits when the workspace data was replaced (sign-in to another sandbox, or Reset demo). */
  readonly workspaceChanged$: Observable<void> = merge(
    this.session$.pipe(
      map((s) => s?.sandbox.id ?? null),
      distinctUntilChanged(),
      skip(1),
    ),
    this.reset$$,
  ).pipe(map(() => undefined));

  get session(): Session | null {
    return this.session$$.value;
  }
  get token(): string | null {
    return this.session$$.value?.token ?? null;
  }
  get user(): Member | null {
    return this.session$$.value?.user ?? null;
  }
  get isAdmin(): boolean {
    return this.user?.role === 'admin';
  }

  isAuthenticated(now = Date.now()): boolean {
    const s = this.session$$.value;
    return !!s && new Date(s.sandbox.expiresAt).getTime() > now;
  }

  loginAsDemo(role: Role): Observable<Session> {
    return this.http
      .post<Session>(`${environment.apiBase}/auth/demo`, { role }, { context: silentErrors(), withCredentials: true })
      .pipe(tap((session) => this.setSession(session)));
  }

  /** Re-reads the user (an admin may have changed this account's role). */
  refreshUser(): Observable<Member> {
    return this.http.get<{ user: Member; sandbox: Sandbox }>(`${environment.apiBase}/auth/me`).pipe(
      tap(({ user, sandbox }) => {
        const current = this.session$$.value;
        if (current) this.setSession({ ...current, user, sandbox });
      }),
      map(({ user }) => user),
    );
  }

  resetDemo(): Observable<Sandbox> {
    return this.http.post<{ sandbox: Sandbox }>(`${environment.apiBase}/sandbox/reset`, {}).pipe(
      map(({ sandbox }) => sandbox),
      tap((sandbox) => {
        const current = this.session$$.value;
        if (current) this.setSession({ ...current, sandbox });
        this.reset$$.next();
      }),
    );
  }

  logout(): void {
    this.clearSession();
  }

  clearSession(): void {
    this.storage.write(null);
    this.session$$.next(null);
  }

  private setSession(session: Session): void {
    this.storage.write(session);
    this.session$$.next(session);
  }
}
