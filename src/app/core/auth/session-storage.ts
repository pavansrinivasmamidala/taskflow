import { Injectable } from '@angular/core';
import type { Session } from '../models';

const KEY = 'taskflow.session';

/** localStorage wrapper that tolerates private mode and blocked storage. */
@Injectable({ providedIn: 'root' })
export class SessionStorage {
  read(): Session | null {
    try {
      const raw = globalThis.localStorage?.getItem(KEY);
      if (!raw) return null;
      const session = JSON.parse(raw) as Session;
      if (!session?.token || !session.user || !session.sandbox) return null;
      if (new Date(session.sandbox.expiresAt).getTime() <= Date.now()) return null;
      return session;
    } catch {
      return null;
    }
  }

  write(session: Session | null): void {
    try {
      if (session) globalThis.localStorage?.setItem(KEY, JSON.stringify(session));
      else globalThis.localStorage?.removeItem(KEY);
    } catch {
      // Storage unavailable: the session lives in memory for this tab only.
    }
  }
}
