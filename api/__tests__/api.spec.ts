import request from 'supertest';
import type { Express } from 'express';
import type { Store } from '../_src/store/store';
import { api, login, makeApp, storeFactories, type Session } from './helpers';

describe.each(storeFactories)('TaskFlow API with the %s store', (_name, makeStore) => {
  let store: Store;
  let app: Express;
  let admin: Session;
  let member: Session;

  beforeAll(async () => {
    store = makeStore();
    app = makeApp(store);
    admin = await login(app, 'admin');
    // Same sandbox, other role: the sandbox cookie carries it across sign-ins.
    member = await login(app, 'member', admin.cookie);
  });

  afterAll(() => store.close());

  describe('health and errors', () => {
    it('reports storage mode', async () => {
      const res = await request(app).get('/api/health').expect(200);
      expect(res.body).toMatchObject({ ok: true, storage: store.kind, jwtConfigured: true });
    });

    it('returns consistent error JSON for unknown routes', async () => {
      const res = await request(app).get('/api/nope').expect(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
    });

    it('rejects malformed JSON with a 400', async () => {
      const res = await request(app)
        .post('/api/auth/demo')
        .set('Content-Type', 'application/json')
        .send('{"role":')
        .expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('auth and sandboxes', () => {
    it('signs in as the demo admin and member with role-specific users', () => {
      expect(admin.user.role).toBe('admin');
      expect(member.user.role).toBe('member');
      expect(member.sandbox.id).toBe(admin.sandbox.id);
    });

    it('validates the demo role', async () => {
      const res = await request(app).post('/api/auth/demo').send({ role: 'owner' }).expect(400);
      expect(res.body.error.details[0].path).toBe('role');
    });

    it('requires a bearer token', async () => {
      const res = await request(app).get('/api/projects').expect(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects a forged token', async () => {
      await request(app).get('/api/projects').set('Authorization', 'Bearer not.a.jwt').expect(401);
    });

    it('returns the current user', async () => {
      const res = await api(app, member).get('/api/auth/me').expect(200);
      expect(res.body.user.id).toBe(member.user.id);
      expect(res.body.sandbox.id).toBe(member.sandbox.id);
    });

    it('gives a new visitor their own sandbox', async () => {
      const other = await login(app, 'admin');
      expect(other.sandbox.id).not.toBe(admin.sandbox.id);
      await api(app, other).post('/api/projects', { name: 'Visitor only project' }).expect(201);
      const mine = await api(app, admin).get('/api/projects').expect(200);
      expect(mine.body.map((p: { name: string }) => p.name)).not.toContain('Visitor only project');
    });
  });

  describe('projects and boards', () => {
    it('lists seeded projects', async () => {
      const res = await api(app, member).get('/api/projects').expect(200);
      expect(res.body.map((p: { key: string }) => p.key)).toEqual(['WEB', 'MOB', 'ONB']);
    });

    it('returns a board with ordered columns and tasks', async () => {
      const res = await api(app, member).get('/api/projects/prj_web/board').expect(200);
      expect(res.body.columns.map((c: { name: string }) => c.name)).toEqual(['To do', 'In progress', 'Review', 'Done']);
      expect(res.body.tasks.length).toBeGreaterThan(5);
      expect(res.body.tasks[0]).toHaveProperty('commentCount');
    });

    it('lets members create projects with default columns', async () => {
      const res = await api(app, member)
        .post('/api/projects', { name: 'Quarterly Planning', description: 'Q3' })
        .expect(201);
      expect(res.body.key).toBe('QP');
      const cols = await api(app, member).get(`/api/projects/${res.body.id}/columns`).expect(200);
      expect(cols.body).toHaveLength(4);
    });

    it('rejects duplicate project names', async () => {
      await api(app, member).post('/api/projects', { name: 'website relaunch' }).expect(409);
    });

    it('forbids members from deleting projects', async () => {
      const res = await api(app, member).del('/api/projects/prj_onb').expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('lets admins delete projects with their tasks', async () => {
      const created = await api(app, admin).post('/api/projects', { name: 'Temporary' }).expect(201);
      await api(app, admin).post('/api/tasks', { projectId: created.body.id, title: 'Short-lived' }).expect(201);
      await api(app, admin).del(`/api/projects/${created.body.id}`).expect(204);
      await api(app, admin).get(`/api/projects/${created.body.id}`).expect(404);
      const tasks = await api(app, admin).get(`/api/tasks?projectId=${created.body.id}`).expect(200);
      expect(tasks.body).toHaveLength(0);
    });

    it('lists every column in the workspace', async () => {
      const res = await api(app, member).get('/api/columns').expect(200);
      expect(res.body.length).toBeGreaterThanOrEqual(12);
    });

    it('manages columns', async () => {
      const col = await api(app, admin)
        .post('/api/projects/prj_mob/columns', { name: 'Blocked', category: 'in_progress' })
        .expect(201);
      expect(col.body.position).toBe(4);
      const moved = await api(app, admin).patch(`/api/columns/${col.body.id}`, { position: 1 }).expect(200);
      expect(moved.body.position).toBe(1);
      const cols = await api(app, admin).get('/api/projects/prj_mob/columns').expect(200);
      expect(cols.body.map((c: { position: number }) => c.position)).toEqual([0, 1, 2, 3, 4]);
      await api(app, member).del(`/api/columns/${col.body.id}`).expect(403);
      await api(app, admin).del(`/api/columns/${col.body.id}`).expect(204);
      await api(app, admin).del('/api/columns/col_mob_done').expect(409);
    });
  });

  describe('tasks', () => {
    it('validates input and returns field details', async () => {
      const res = await api(app, member)
        .post('/api/tasks', { projectId: 'prj_web', title: '', dueDate: '2026-13-45' })
        .expect(400);
      const paths = res.body.error.details.map((d: { path: string }) => d.path);
      expect(paths).toEqual(expect.arrayContaining(['title', 'dueDate']));
    });

    it('rejects a start date after the due date', async () => {
      const res = await api(app, member)
        .post('/api/tasks', {
          projectId: 'prj_web',
          title: 'Bad dates',
          startDate: '2030-02-10',
          dueDate: '2030-02-01',
        })
        .expect(400);
      expect(res.body.error.details[0].path).toBe('startDate');
    });

    it('rejects a duplicate title on the same board but allows it on another board', async () => {
      const res = await api(app, member)
        .post('/api/tasks', { projectId: 'prj_web', title: 'build RESPONSIVE header' })
        .expect(409);
      expect(res.body.error.details[0].path).toBe('title');
      await api(app, member).post('/api/tasks', { projectId: 'prj_onb', title: 'Build responsive header' }).expect(201);
    });

    it('creates, reads, updates and deletes a task', async () => {
      const created = await api(app, member)
        .post('/api/tasks', {
          projectId: 'prj_web',
          columnId: 'col_web_todo',
          title: 'Write unit tests',
          labels: ['QA', 'qa', 'testing'],
          priority: 'high',
          assigneeId: 'mem_sam',
          startDate: '2030-01-01',
          dueDate: '2030-01-05',
        })
        .expect(201);
      expect(created.body).toMatchObject({
        columnId: 'col_web_todo',
        labels: ['qa', 'testing'],
        createdBy: member.user.id,
      });

      const updated = await api(app, member)
        .patch(`/api/tasks/${created.body.id}`, {
          title: 'Write more unit tests',
          assigneeId: null,
          dueDate: '2030-01-09',
        })
        .expect(200);
      expect(updated.body).toMatchObject({
        title: 'Write more unit tests',
        assigneeId: null,
        dueDate: '2030-01-09',
        startDate: '2030-01-01',
      });

      await api(app, member).patch(`/api/tasks/${created.body.id}`, { startDate: '2030-02-01' }).expect(400);
      await api(app, member).patch(`/api/tasks/${created.body.id}`, { bogus: true }).expect(400);
      await api(app, member).del(`/api/tasks/${created.body.id}`).expect(204);
      await api(app, member).get(`/api/tasks/${created.body.id}`).expect(404);
    });

    it('moves a task across columns and keeps positions contiguous', async () => {
      const before = await api(app, member).get('/api/projects/prj_web/board').expect(200);
      const todo = before.body.tasks.filter((t: { columnId: string }) => t.columnId === 'col_web_todo');
      const task = todo[0];
      await api(app, member)
        .post(`/api/tasks/${task.id}/move`, { columnId: 'col_web_review', position: 0 })
        .expect(200);

      const after = await api(app, member).get('/api/projects/prj_web/board').expect(200);
      const byCol = (id: string) => after.body.tasks.filter((t: { columnId: string }) => t.columnId === id);
      expect(byCol('col_web_review')[0].id).toBe(task.id);
      for (const col of ['col_web_todo', 'col_web_review']) {
        expect(byCol(col).map((t: { position: number }) => t.position)).toEqual(
          byCol(col).map((_: unknown, i: number) => i),
        );
      }
    });

    it('reorders within a column', async () => {
      const board = await api(app, member).get('/api/projects/prj_web/board').expect(200);
      const tasks = board.body.tasks as Array<{ id: string; columnId: string }>;
      const columnId = board.body.columns
        .map((c: { id: string }) => c.id)
        .find((id: string) => tasks.filter((t) => t.columnId === id).length > 1);
      const col = tasks.filter((t) => t.columnId === columnId);
      expect(col.length).toBeGreaterThan(1);
      await api(app, member).post(`/api/tasks/${col[0]!.id}/move`, { columnId, position: 99 }).expect(200);
      const after = await api(app, member).get(`/api/tasks?columnId=${columnId}`).expect(200);
      expect(after.body[after.body.length - 1].id).toBe(col[0]!.id);
      expect(after.body.map((t: { position: number }) => t.position)).toEqual(
        after.body.map((_: unknown, i: number) => i),
      );
    });

    it('refuses to move a task to another board', async () => {
      await api(app, member).post('/api/tasks/tsk_web_01/move', { columnId: 'col_mob_todo', position: 0 }).expect(400);
    });

    it('filters tasks by assignee', async () => {
      const res = await api(app, member).get('/api/tasks?assigneeId=mem_sam').expect(200);
      expect(res.body.every((t: { assigneeId: string }) => t.assigneeId === 'mem_sam')).toBe(true);
    });
  });

  describe('comments', () => {
    it('adds and lists comments, and enforces who can delete them', async () => {
      const created = await api(app, admin).post('/api/tasks/tsk_web_02/comments', { body: 'Looks great' }).expect(201);
      const list = await api(app, member).get('/api/tasks/tsk_web_02/comments').expect(200);
      expect(list.body.at(-1)).toMatchObject({ body: 'Looks great', authorId: admin.user.id });
      await api(app, member).del(`/api/comments/${created.body.id}`).expect(403);
      await api(app, admin).del(`/api/comments/${created.body.id}`).expect(204);
      await api(app, member).post('/api/tasks/tsk_web_02/comments', { body: '   ' }).expect(400);
    });
  });

  describe('members (admin only)', () => {
    it('blocks members from managing the team', async () => {
      await api(app, member).post('/api/members', { name: 'New Person', email: 'new@example.com' }).expect(403);
      await api(app, member).patch('/api/members/mem_sam', { role: 'admin' }).expect(403);
    });

    it('lets admins add, update and remove members', async () => {
      const created = await api(app, admin)
        .post('/api/members', { name: 'Robin Vale', email: 'Robin@Example.com' })
        .expect(201);
      expect(created.body).toMatchObject({ email: 'robin@example.com', role: 'member' });
      await api(app, admin).post('/api/members', { name: 'Robin Again', email: 'robin@example.com' }).expect(409);
      const promoted = await api(app, admin).patch(`/api/members/${created.body.id}`, { role: 'admin' }).expect(200);
      expect(promoted.body.role).toBe('admin');
      await api(app, admin).del(`/api/members/${created.body.id}`).expect(204);
    });

    it('unassigns tasks when a member is removed', async () => {
      const m = await api(app, admin).post('/api/members', { name: 'Kim Short', email: 'kim@example.com' }).expect(201);
      const t = await api(app, admin)
        .post('/api/tasks', { projectId: 'prj_mob', title: 'Assigned to Kim', assigneeId: m.body.id })
        .expect(201);
      await api(app, admin).del(`/api/members/${m.body.id}`).expect(204);
      const after = await api(app, admin).get(`/api/tasks/${t.body.id}`).expect(200);
      expect(after.body.assigneeId).toBeNull();
    });

    it('protects the admin from locking themselves out', async () => {
      await api(app, admin).patch(`/api/members/${admin.user.id}`, { role: 'member' }).expect(409);
      await api(app, admin).del(`/api/members/${admin.user.id}`).expect(409);
      await api(app, admin).del('/api/members/mem_member').expect(409);
    });
  });

  describe('search and dashboard', () => {
    it('searches titles, descriptions and labels', async () => {
      const res = await api(app, member).get('/api/search?q=a11y').expect(200);
      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body[0]).toHaveProperty('projectName');
      const title = await api(app, member).get('/api/search?q=Launch').expect(200);
      expect(title.body[0].title).toBe('Launch checklist');
    });

    it('treats LIKE wildcards literally', async () => {
      const res = await api(app, member).get('/api/search?q=%25%25%25').expect(200);
      expect(res.body).toEqual([]);
    });

    it('requires a query', async () => {
      await api(app, member).get('/api/search?q=').expect(400);
    });

    it('summarises tasks for the dashboard', async () => {
      const res = await api(app, member).get('/api/dashboard').expect(200);
      const { totals, byStatus, workload } = res.body;
      expect(totals.open + totals.done).toBe(totals.total);
      expect(byStatus.reduce((s: number, x: { count: number }) => s + x.count, 0)).toBe(totals.total);
      expect(workload.length).toBeGreaterThan(0);
    });
  });

  describe('reset demo', () => {
    it('restores the seed in the same sandbox', async () => {
      const s = await login(app, 'admin');
      await api(app, s).post('/api/projects', { name: 'Will be gone' }).expect(201);
      await api(app, s).del('/api/projects/prj_web').expect(204);
      const reset = await api(app, s).post('/api/sandbox/reset').expect(200);
      expect(reset.body.sandbox.id).toBe(s.sandbox.id);
      const projects = await api(app, s).get('/api/projects').expect(200);
      expect(projects.body.map((p: { key: string }) => p.key)).toEqual(['WEB', 'MOB', 'ONB']);
    });
  });
});
