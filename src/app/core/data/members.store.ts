import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { silentErrors } from '../http/http-context';
import type { Member, Role } from '../models';
import { CollectionStore } from './collection-store';

export interface MemberInput {
  name: string;
  email: string;
  title: string;
  role: Role;
}

@Injectable({ providedIn: 'root' })
export class MembersStore extends CollectionStore<Member> {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBase}/members`;

  protected fetch(): Observable<Member[]> {
    return this.http.get<Member[]>(this.url);
  }

  protected override sort(items: Member[]): Member[] {
    return [...items].sort((a, b) => a.name.localeCompare(b.name));
  }

  create(input: MemberInput): Observable<Member> {
    return this.http.post<Member>(this.url, input, { context: silentErrors() }).pipe(tap((m) => this.upsert(m)));
  }

  update(id: string, patch: Partial<MemberInput>): Observable<Member> {
    return this.http.patch<Member>(`${this.url}/${encodeURIComponent(id)}`, patch).pipe(tap((m) => this.upsert(m)));
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(id)}`).pipe(tap(() => this.remove(id)));
  }
}
