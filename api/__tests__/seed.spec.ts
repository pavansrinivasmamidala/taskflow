import { addDays, buildSeed, DEMO_ADMIN_ID, DEMO_MEMBER_ID, prng } from '../_src/seed';

describe('seed', () => {
  it('is deterministic for the same day', () => {
    expect(buildSeed('2026-12-09')).toEqual(buildSeed('2026-12-09'));
  });

  it('has the two demo identities with the right roles', () => {
    const { members } = buildSeed('2026-12-09');
    expect(members.find((m) => m.id === DEMO_ADMIN_ID)?.role).toBe('admin');
    expect(members.find((m) => m.id === DEMO_MEMBER_ID)?.role).toBe('member');
  });

  it('keeps start dates on or before due dates and titles unique per board', () => {
    const { tasks } = buildSeed('2026-12-09');
    for (const t of tasks) if (t.startDate && t.dueDate) expect(t.startDate <= t.dueDate).toBe(true);
    const keys = tasks.map((t) => `${t.projectId}:${t.title.toLowerCase()}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('includes some overdue open work so the dashboard has something to show', () => {
    const { tasks, columns } = buildSeed('2026-12-09');
    const done = new Set(columns.filter((c) => c.category === 'done').map((c) => c.id));
    expect(tasks.some((t) => !done.has(t.columnId) && t.dueDate && t.dueDate < '2026-12-09')).toBe(true);
  });

  it('prng and date helpers behave', () => {
    const a = prng(1);
    const b = prng(1);
    expect([a(), a()]).toEqual([b(), b()]);
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });
});
