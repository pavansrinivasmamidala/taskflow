import { buildDashboard } from '../_src/dashboard';
import { buildSeed } from '../_src/seed';

describe('buildDashboard', () => {
  const today = '2026-12-09';
  const seed = buildSeed(today);
  const dash = buildDashboard(today, seed.tasks, seed.columns, seed.members, seed.projects);

  it('counts every task once by status', () => {
    expect(dash.byStatus.map((s) => s.category)).toEqual(['todo', 'in_progress', 'review', 'done']);
    expect(dash.byStatus.reduce((n, s) => n + s.count, 0)).toBe(seed.tasks.length);
  });

  it('lists overdue open tasks, most overdue first', () => {
    expect(dash.overdue.length).toBe(dash.totals.overdue);
    for (const o of dash.overdue) expect(o.dueDate < today).toBe(true);
    const days = dash.overdue.map((o) => o.daysOverdue);
    expect([...days].sort((a, b) => b - a)).toEqual(days);
  });

  it('weights workload by priority', () => {
    const row = buildDashboard(
      today,
      [
        {
          ...seed.tasks[0]!,
          assigneeId: 'mem_sam',
          priority: 'urgent',
          columnId: 'col_web_todo',
          dueDate: '2026-12-10',
        },
      ],
      seed.columns,
      seed.members,
      seed.projects,
    ).workload.find((w) => w.memberId === 'mem_sam');
    expect(row).toMatchObject({ open: 1, points: 5, dueThisWeek: 1, overdue: 0 });
  });

  it('adds an Unassigned bucket when needed', () => {
    const dash2 = buildDashboard(
      today,
      [{ ...seed.tasks[0]!, assigneeId: null }],
      seed.columns,
      seed.members,
      seed.projects,
    );
    expect(dash2.byAssignee.at(-1)).toMatchObject({ memberId: null, name: 'Unassigned' });
  });
});
