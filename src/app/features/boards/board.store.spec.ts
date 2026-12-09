import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fakeBoard, fakeTask, signInAs } from '../../../testing/fixtures';
import { TasksApi } from '../../core/data/tasks-api.service';
import type { Task } from '../../core/models';
import { applyMove, BoardStore, type ColumnView } from './board.store';

describe('applyMove', () => {
  const tasks = fakeBoard().tasks;
  const order = (list: Task[], col: string) =>
    list
      .filter((t) => t.columnId === col)
      .sort((a, b) => a.position - b.position)
      .map((t) => `${t.id}${t.position}`);

  it('reorders within a column', () => {
    const next = applyMove(tasks, 'a', 'todo', 2);
    expect(order(next, 'todo')).toEqual(['b0', 'c1', 'a2']);
  });

  it('moves across columns and renumbers both', () => {
    const next = applyMove(tasks, 'b', 'doing', 0);
    expect(order(next, 'todo')).toEqual(['a0', 'c1']);
    expect(order(next, 'doing')).toEqual(['b0', 'd1']);
  });

  it('clamps out-of-range indexes and ignores unknown tasks', () => {
    expect(order(applyMove(tasks, 'a', 'doing', 99), 'doing')).toEqual(['d0', 'a1']);
    expect(applyMove(tasks, 'zzz', 'doing', 0)).toBe(tasks);
  });
});

@Component({ selector: 'tf-host', template: '', providers: [BoardStore] })
class HostComponent {
  readonly store = inject(BoardStore);
}

describe('BoardStore', () => {
  let store: BoardStore;
  let http: HttpTestingController;
  let views: ColumnView[] = [];

  beforeEach(() => {
    signInAs('member');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.createComponent(HostComponent).componentInstance.store;
    http = TestBed.inject(HttpTestingController);
    store.columns$.subscribe((v) => (views = v));
    store.load('prj_web');
    http.expectOne('/api/projects/prj_web/board').flush(fakeBoard());
  });

  afterEach(() => http.verify());

  const ids = (col: string) => views.find((v) => v.column.id === col)!.tasks.map((t) => t.id);

  it('groups tasks into ordered columns', () => {
    expect(views.map((v) => v.column.name)).toEqual(['To do', 'In progress', 'Done']);
    expect(ids('todo')).toEqual(['a', 'b', 'c']);
  });

  it('moves optimistically and persists through the API', () => {
    let saved: Task | undefined;
    store.moveTask('a', 'done', 0).subscribe((t) => (saved = t));
    expect(ids('done')).toEqual(['a']);
    const req = http.expectOne('/api/tasks/a/move');
    expect(req.request.body).toEqual({ columnId: 'done', position: 0 });
    req.flush(fakeTask('a', 'done', 0));
    expect(saved?.columnId).toBe('done');
  });

  it('rolls back when the API rejects a move', () => {
    let failed = false;
    store.moveTask('a', 'done', 0).subscribe({ error: () => (failed = true) });
    expect(ids('done')).toEqual(['a']);
    http
      .expectOne('/api/tasks/a/move')
      .flush({ error: { code: 'X', message: 'no' } }, { status: 400, statusText: 'Bad' });
    expect(failed).toBe(true);
    expect(ids('done')).toEqual([]);
    expect(ids('todo')).toEqual(['a', 'b', 'c']);
  });

  it('applies task changes from elsewhere in the app', () => {
    const api = TestBed.inject(TasksApi);
    api.notify({ type: 'created', task: fakeTask('new', 'doing', 1) });
    expect(ids('doing')).toEqual(['d', 'new']);
    api.notify({ type: 'deleted', id: 'b', projectId: 'prj_web' });
    expect(ids('todo')).toEqual(['a', 'c']);
    api.notify({ type: 'created', task: fakeTask('other', 'x', 0, { projectId: 'prj_other' }) });
    expect(views.flatMap((v) => v.tasks).some((t) => t.id === 'other')).toBe(false);
  });
});
