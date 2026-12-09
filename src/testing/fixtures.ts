import type { Board, BoardColumn, Member, Session, Task } from '../app/core/models';

export function fakeMember(id: string, role: 'admin' | 'member' = 'member', name = id): Member {
  return {
    id,
    name,
    email: `${id}@example.com`,
    role,
    title: '',
    color: '#2F5FA7',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

export function fakeSession(role: 'admin' | 'member' = 'admin', sandboxId = 'sbx-1'): Session {
  const id = role === 'admin' ? 'mem_admin' : 'mem_member';
  return {
    token: `token-${role}`,
    user: fakeMember(id, role, role === 'admin' ? 'Avery Quinn' : 'Jordan Ellis'),
    sandbox: {
      id: sandboxId,
      createdAt: '2026-12-01T00:00:00.000Z',
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
  };
}

export function signInAs(role: 'admin' | 'member' | null): void {
  if (role) localStorage.setItem('taskflow.session', JSON.stringify(fakeSession(role)));
  else localStorage.removeItem('taskflow.session');
}

export function fakeTask(id: string, columnId: string, position: number, extra: Partial<Task> = {}): Task {
  return {
    id,
    projectId: 'prj_web',
    columnId,
    position,
    title: `Task ${id}`,
    description: '',
    assigneeId: null,
    priority: 'medium',
    labels: [],
    startDate: null,
    dueDate: null,
    createdBy: 'mem_admin',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    commentCount: 0,
    ...extra,
  };
}

export const COLUMNS: BoardColumn[] = [
  { id: 'todo', projectId: 'prj_web', name: 'To do', category: 'todo', position: 0 },
  { id: 'doing', projectId: 'prj_web', name: 'In progress', category: 'in_progress', position: 1 },
  { id: 'done', projectId: 'prj_web', name: 'Done', category: 'done', position: 2 },
];

export function fakeBoard(): Board {
  return {
    project: {
      id: 'prj_web',
      name: 'Website Relaunch',
      key: 'WEB',
      description: '',
      color: '#0B6E63',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    columns: COLUMNS,
    tasks: [fakeTask('a', 'todo', 0), fakeTask('b', 'todo', 1), fakeTask('c', 'todo', 2), fakeTask('d', 'doing', 0)],
  };
}
