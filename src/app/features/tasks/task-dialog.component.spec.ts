import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { fakeBoard, fakeMember, fakeTask, signInAs } from '../../../testing/fixtures';
import type { TaskDialogData } from '../../shared/task-dialog.service';
import { TaskDialogComponent } from './task-dialog.component';

describe('TaskDialogComponent (reactive form)', () => {
  let fixture: ComponentFixture<TaskDialogComponent>;
  let component: TaskDialogComponent;
  let http: HttpTestingController;
  const close = jest.fn();

  async function open(data: TaskDialogData) {
    signInAs('member');
    close.mockReset();
    TestBed.configureTestingModule({
      imports: [TaskDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
      ],
    });
    fixture = TestBed.createComponent(TaskDialogComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/members').flush([fakeMember('mem_sam', 'member', 'Sam Okafor')]);
    http.expectOne('/api/projects').flush([fakeBoard().project]);
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const today = new Date();
  const daysFromNow = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);

  afterEach(() => http.verify());

  describe('create mode', () => {
    beforeEach(async () => {
      await open({ mode: 'create', projectId: 'prj_web', columnId: 'doing' });
      http.expectOne('/api/projects/prj_web/board').flush(fakeBoard());
      fixture.detectChanges();
    });

    it('preselects the board column it was opened from', () => {
      expect(component.form.controls.columnId.value).toBe('doing');
    });

    it('lists every error in an alert summary on submit', async () => {
      component.form.patchValue({ title: '  ', dueDate: daysFromNow(-1) });
      component.save();
      fixture.detectChanges();
      await fixture.whenStable();
      const summary = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
      expect(summary?.textContent).toContain('There are 2 problems');
      expect(summary?.textContent).toContain("Title can't be only spaces.");
      expect(summary?.textContent).toContain("Due date can't be in the past.");
      expect(summary?.querySelector('a')?.getAttribute('href')).toBe('#task-title');
      http.expectNone('/api/tasks');
    });

    it('rejects a title that already exists on this board', () => {
      component.form.patchValue({ title: 'task A' });
      expect(component.form.controls.title.hasError('titleTaken')).toBe(true);
    });

    it('rejects a start date after the due date', () => {
      component.form.patchValue({ title: 'Fresh', startDate: daysFromNow(10), dueDate: daysFromNow(5) });
      component.save();
      fixture.detectChanges();
      expect(component.form.hasError('startAfterDue')).toBe(true);
      expect(text()).toContain('Start date must be on or before the due date.');
    });

    it('creates the task and closes with the change', () => {
      component.form.patchValue({
        title: ' Write tests ',
        priority: 'high',
        assigneeId: 'mem_sam',
        dueDate: daysFromNow(3),
      });
      component.form.controls.labels.setValue(['qa']);
      component.save();
      const req = http.expectOne({ method: 'POST', url: '/api/tasks' });
      expect(req.request.body).toMatchObject({
        projectId: 'prj_web',
        columnId: 'doing',
        title: 'Write tests',
        priority: 'high',
        assigneeId: 'mem_sam',
        labels: ['qa'],
        startDate: null,
      });
      expect(req.request.body.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      req.flush(fakeTask('new', 'doing', 1, { title: 'Write tests' }));
      expect(close).toHaveBeenCalledWith({ type: 'created', task: expect.objectContaining({ id: 'new' }) });
    });

    it('shows server-side validation errors on the right field', () => {
      component.form.patchValue({ title: 'Race condition' });
      component.save();
      http.expectOne('/api/tasks').flush(
        {
          error: {
            code: 'CONFLICT',
            message: 'dup',
            details: [{ path: 'title', message: 'Someone just used this title.' }],
          },
        },
        { status: 409, statusText: 'Conflict' },
      );
      fixture.detectChanges();
      expect(component.form.controls.title.getError('server')).toBe('Someone just used this title.');
      expect(close).not.toHaveBeenCalled();
    });
  });

  describe('edit mode', () => {
    beforeEach(async () => {
      await open({ mode: 'edit', taskId: 'a' });
      http.expectOne('/api/tasks/a').flush(fakeTask('a', 'todo', 0, { title: 'Task a', dueDate: '2020-01-01' }));
      http.expectOne('/api/projects/prj_web/board').flush(fakeBoard());
      http
        .expectOne('/api/tasks/a/comments')
        .flush([{ id: 'c1', taskId: 'a', authorId: 'mem_sam', body: 'Looks good', createdAt: '2026-12-01T10:00:00Z' }]);
      fixture.detectChanges();
    });

    it('keeps its own title and an existing overdue date valid', () => {
      expect(component.form.controls.title.valid).toBe(true);
      expect(component.form.controls.dueDate.valid).toBe(true);
      expect(text()).toContain('Looks good');
    });

    it('saves changes and moves the task when its status changes', () => {
      component.form.patchValue({ description: 'More detail', columnId: 'done' });
      component.save();
      http.expectOne({ method: 'PATCH', url: '/api/tasks/a' }).flush(fakeTask('a', 'todo', 0));
      const move = http.expectOne('/api/tasks/a/move');
      expect(move.request.body.columnId).toBe('done');
      move.flush(fakeTask('a', 'done', 0));
      expect(close).toHaveBeenCalledWith({ type: 'updated', task: expect.objectContaining({ columnId: 'done' }) });
    });

    it('posts a comment', () => {
      component.commentForm.setValue({ body: 'On it' });
      component.addComment();
      http
        .expectOne({ method: 'POST', url: '/api/tasks/a/comments' })
        .flush({ id: 'c2', taskId: 'a', authorId: 'mem_member', body: 'On it', createdAt: '2026-12-02T10:00:00Z' });
      expect(component.comments().map((c) => c.body)).toEqual(['Looks good', 'On it']);
    });
  });
});

describe('TaskDialogComponent error summary', () => {
  it('rebuilds the summary on a second invalid submit', async () => {
    signInAs('member');
    TestBed.configureTestingModule({
      imports: [TaskDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { mode: 'create', projectId: 'prj_web' } },
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
      ],
    });
    const fixture = TestBed.createComponent(TaskDialogComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/members').flush([]);
    http.expectOne('/api/projects').flush([fakeBoard().project]);
    http.expectOne('/api/projects/prj_web/board').flush(fakeBoard());
    const c = fixture.componentInstance;

    c.save();
    expect(c.fieldErrors().map((e) => e.id)).toEqual(['task-title']);
    c.form.patchValue({ title: 'Task a', dueDate: new Date(2020, 0, 1) });
    c.save();
    expect(c.fieldErrors().map((e) => e.message)).toEqual([
      'A task with this title already exists on this board.',
      "Due date can't be in the past.",
    ]);
    http.verify();
  });
});
