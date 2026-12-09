import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { COLUMNS, fakeMember, fakeTask } from '../../../testing/fixtures';
import type { Task } from '../../core/models';
import { TaskCardComponent, type MoveRequest } from './task-card.component';

describe('TaskCardComponent', () => {
  let fixture: ComponentFixture<TaskCardComponent>;
  let moves: MoveRequest[];
  let opened: Task[];

  function render(task: Task, index = 1, size = 3, done = false) {
    TestBed.configureTestingModule({
      imports: [TaskCardComponent],
      providers: [{ provide: MatIconRegistry, useClass: FakeMatIconRegistry }],
    });
    fixture = TestBed.createComponent(TaskCardComponent);
    fixture.componentRef.setInput('task', task);
    fixture.componentRef.setInput('columns', COLUMNS);
    fixture.componentRef.setInput('members', new Map([['mem_sam', fakeMember('mem_sam', 'member', 'Sam Okafor')]]));
    fixture.componentRef.setInput('index', index);
    fixture.componentRef.setInput('columnSize', size);
    fixture.componentRef.setInput('done', done);
    moves = [];
    opened = [];
    fixture.componentInstance.move.subscribe((m) => moves.push(m));
    fixture.componentInstance.open.subscribe((t) => opened.push(t));
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const key = (k: string, alt = true) => {
    el()
      .querySelector('.title-btn')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: k, altKey: alt, bubbles: true }));
  };

  it('shows title, labels, assignee and an overdue due date in text', () => {
    render(
      fakeTask('a', 'todo', 1, {
        title: 'Ship it',
        labels: ['release'],
        assigneeId: 'mem_sam',
        dueDate: '2020-01-01',
        commentCount: 2,
      }),
    );
    const text = el().textContent!;
    expect(text).toContain('Ship it');
    expect(text).toContain('release');
    expect(text).toContain('Assigned to Sam Okafor');
    expect(text).toContain('Overdue');
    expect(text).toContain('2 comments');
  });

  it('does not call a done task overdue', () => {
    render(fakeTask('a', 'done', 0, { dueDate: '2020-01-01' }), 0, 1, true);
    expect(el().textContent).not.toContain('Overdue');
  });

  it('opens the task when the title is activated', () => {
    render(fakeTask('a', 'todo', 1));
    (el().querySelector('.title-btn') as HTMLButtonElement).click();
    expect(opened.map((t) => t.id)).toEqual(['a']);
  });

  it('labels the move button with the task title', () => {
    render(fakeTask('a', 'todo', 1, { title: 'Ship it' }));
    expect(el().querySelector('.move')!.getAttribute('aria-label')).toBe('Move Ship it');
  });

  it('moves with Alt + arrow keys', () => {
    render(fakeTask('a', 'doing', 1), 1, 3);
    key('ArrowUp');
    key('ArrowDown');
    key('ArrowLeft');
    key('ArrowRight');
    expect(moves.map((m) => [m.toColumnId, m.index])).toEqual([
      ['doing', 0],
      ['doing', 2],
      ['todo', 1],
      ['done', 1],
    ]);
  });

  it('ignores arrows without Alt and moves past the edges', () => {
    render(fakeTask('a', 'todo', 0), 0, 1);
    key('ArrowUp');
    key('ArrowDown');
    key('ArrowLeft');
    key('ArrowRight', false);
    expect(moves).toEqual([]);
  });
});
