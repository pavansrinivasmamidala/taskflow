import { COLUMNS, fakeMember, fakeTask } from '../../../testing/fixtures';
import type { Project } from '../../core/models';
import { EMPTY_FILTER, rowMatches, sortValue, toRows } from './task-table';

const projects: Project[] = [
  { id: 'prj_web', name: 'Website Relaunch', key: 'WEB', description: '', color: '#000', createdAt: '' },
];
const members = [fakeMember('mem_sam', 'member', 'Sam Okafor')];
const rows = toRows(
  [
    fakeTask('a', 'todo', 0, {
      title: 'Launch checklist',
      priority: 'urgent',
      assigneeId: 'mem_sam',
      dueDate: '2030-01-02',
      labels: ['release'],
    }),
    fakeTask('b', 'done', 0, { title: 'Audit templates', priority: 'low', dueDate: null }),
    fakeTask('c', 'doing', 0, { title: 'Header', priority: 'high', dueDate: '2029-05-05' }),
  ],
  projects,
  members,
  COLUMNS,
);
const f = (partial: Partial<typeof EMPTY_FILTER>) => JSON.stringify({ ...EMPTY_FILTER, ...partial });

describe('task table helpers', () => {
  it('joins project, column and assignee names', () => {
    expect(rows[0]).toMatchObject({
      projectName: 'Website Relaunch',
      status: 'To do',
      assigneeName: 'Sam Okafor',
      category: 'todo',
    });
    expect(rows[1]!.assigneeName).toBe('Unassigned');
  });

  it('filters by free text across title, labels and people', () => {
    expect(rows.filter((r) => rowMatches(r, f({ text: 'release' }))).map((r) => r.id)).toEqual(['a']);
    expect(rows.filter((r) => rowMatches(r, f({ text: 'sam' }))).map((r) => r.id)).toEqual(['a']);
    expect(rows.filter((r) => rowMatches(r, f({ text: '' }))).length).toBe(3);
  });

  it('filters by select values, including unassigned', () => {
    expect(rows.filter((r) => rowMatches(r, f({ priority: 'high' }))).map((r) => r.id)).toEqual(['c']);
    expect(rows.filter((r) => rowMatches(r, f({ category: 'done' }))).map((r) => r.id)).toEqual(['b']);
    expect(rows.filter((r) => rowMatches(r, f({ assigneeId: 'none' }))).map((r) => r.id)).toEqual(['b', 'c']);
  });

  it('sorts by rank rather than display text', () => {
    const by = (col: string) =>
      [...rows].sort((x, y) => (sortValue(x, col) < sortValue(y, col) ? -1 : 1)).map((r) => r.id);
    expect(by('priority')).toEqual(['a', 'c', 'b']);
    expect(by('status')).toEqual(['a', 'c', 'b']);
    expect(by('dueDate')).toEqual(['c', 'a', 'b']);
    expect(by('title')).toEqual(['b', 'c', 'a']);
  });
});
