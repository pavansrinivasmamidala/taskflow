import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { silentErrors } from '../http/http-context';
import type { Board, BoardColumn, Comment, Dashboard, Task, TaskCreate, TaskInput } from '../models';

export type TaskChange =
  | { type: 'created'; task: Task }
  | { type: 'updated'; task: Task }
  | { type: 'deleted'; id: string; projectId: string };

/** Stateless REST client for tasks, boards, columns and comments. */
@Injectable({ providedIn: 'root' })
export class TasksApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBase;
  private readonly changes$$ = new Subject<TaskChange>();
  /** Every successful task mutation, so boards, the table and the dashboard stay in sync. */
  readonly changes$ = this.changes$$.asObservable();

  board(projectId: string): Observable<Board> {
    return this.http.get<Board>(`${this.base}/projects/${encodeURIComponent(projectId)}/board`);
  }

  allColumns(): Observable<BoardColumn[]> {
    return this.http.get<BoardColumn[]>(`${this.base}/columns`);
  }

  list(filter: { projectId?: string; assigneeId?: string } = {}): Observable<Task[]> {
    const params: Record<string, string> = {};
    if (filter.projectId) params['projectId'] = filter.projectId;
    if (filter.assigneeId) params['assigneeId'] = filter.assigneeId;
    return this.http.get<Task[]>(`${this.base}/tasks`, { params });
  }

  get(id: string): Observable<Task> {
    return this.http.get<Task>(`${this.base}/tasks/${encodeURIComponent(id)}`);
  }

  /** Form submissions show validation errors inline, so they skip the global snackbar. */
  create(input: TaskCreate, context: HttpContext = silentErrors()): Observable<Task> {
    return this.http.post<Task>(`${this.base}/tasks`, input, { context });
  }

  update(id: string, patch: Partial<TaskInput>, context: HttpContext = silentErrors()): Observable<Task> {
    return this.http.patch<Task>(`${this.base}/tasks/${encodeURIComponent(id)}`, patch, { context });
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/tasks/${encodeURIComponent(id)}`);
  }

  move(id: string, columnId: string, position: number): Observable<Task> {
    return this.http.post<Task>(`${this.base}/tasks/${encodeURIComponent(id)}/move`, { columnId, position });
  }

  comments(taskId: string): Observable<Comment[]> {
    return this.http.get<Comment[]>(`${this.base}/tasks/${encodeURIComponent(taskId)}/comments`);
  }

  addComment(taskId: string, body: string): Observable<Comment> {
    return this.http.post<Comment>(`${this.base}/tasks/${encodeURIComponent(taskId)}/comments`, { body });
  }

  deleteComment(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/comments/${encodeURIComponent(id)}`);
  }

  dashboard(today: string): Observable<Dashboard> {
    return this.http.get<Dashboard>(`${this.base}/dashboard`, { params: { today } });
  }

  notify(change: TaskChange): void {
    this.changes$$.next(change);
  }
}
