import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { silentErrors } from '../http/http-context';
import type { Project } from '../models';
import { CollectionStore } from './collection-store';

@Injectable({ providedIn: 'root' })
export class ProjectsStore extends CollectionStore<Project> {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBase}/projects`;

  protected fetch(): Observable<Project[]> {
    return this.http.get<Project[]>(this.url);
  }

  create(input: { name: string; description: string }): Observable<Project> {
    return this.http.post<Project>(this.url, input, { context: silentErrors() }).pipe(tap((p) => this.upsert(p)));
  }

  update(id: string, patch: { name?: string; description?: string }): Observable<Project> {
    return this.http
      .patch<Project>(`${this.url}/${encodeURIComponent(id)}`, patch, { context: silentErrors() })
      .pipe(tap((p) => this.upsert(p)));
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(id)}`).pipe(tap(() => this.remove(id)));
  }
}
