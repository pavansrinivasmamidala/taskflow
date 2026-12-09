import { randomUUID } from 'node:crypto';
import { buildDashboard, type Dashboard } from './dashboard';
import { badRequest, conflict, forbidden, notFound } from './errors';
import { buildSeed, DEMO_ADMIN_ID, DEMO_MEMBER_ID, toDateOnly } from './seed';
import type { Store } from './store/store';
import type {
  BoardColumn,
  ColumnCategory,
  Comment,
  Member,
  PositionUpdate,
  Priority,
  Project,
  Role,
  SandboxInfo,
  Task,
  TaskFilter,
} from './types';

export type TaskDto = Task & { commentCount: number };

export interface BoardDto {
  project: Project;
  columns: BoardColumn[];
  tasks: TaskDto[];
}

export interface SearchHit {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  columnName: string;
  assigneeId: string | null;
  priority: Priority;
}

export interface TaskCreateInput {
  projectId: string;
  columnId?: string;
  title: string;
  description: string;
  assigneeId: string | null;
  priority: Priority;
  labels: string[];
  startDate: string | null;
  dueDate: string | null;
}

export type TaskUpdateInput = Partial<Omit<TaskCreateInput, 'projectId' | 'columnId'>>;

const PROJECT_COLORS = ['#0B6E63', '#8A4FBF', '#B4441A', '#2F5FA7', '#A3236B', '#3F6B2A'];
const MEMBER_COLORS = ['#2F5FA7', '#7A5C00', '#A3236B', '#3F6B2A', '#5B4BA8', '#B4441A'];
const DEFAULT_COLUMNS: Array<[string, ColumnCategory]> = [
  ['To do', 'todo'],
  ['In progress', 'in_progress'],
  ['Review', 'review'],
  ['Done', 'done'],
];

const newId = (prefix: string) => `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const dedupeLabels = (labels: string[]) => [...new Set(labels.map((l) => l.toLowerCase()))];

/** All business rules. Routes stay thin; the store only persists. */
export class TaskflowService {
  constructor(
    readonly store: Store,
    private readonly ttlMs: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // Sandboxes ------------------------------------------------------------------------------

  /** Returns a live sandbox, creating and seeding it when missing or expired. */
  async ensureSandbox(id: string | undefined): Promise<{ sandbox: SandboxInfo; created: boolean }> {
    if (id) {
      const existing = await this.store.getSandbox(id);
      if (existing && new Date(existing.expiresAt) > this.now()) return { sandbox: existing, created: false };
    }
    return { sandbox: await this.seedSandbox(id ?? randomUUID()), created: true };
  }

  async seedSandbox(id: string): Promise<SandboxInfo> {
    const now = this.now();
    await this.store.purgeExpired(now);
    const info: SandboxInfo = {
      id,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + this.ttlMs).toISOString(),
    };
    return this.store.createSandbox(info, buildSeed(toDateOnly(now)));
  }

  /** "Reset demo": reseeds the sandbox in place, keeping its id and expiry. */
  async resetSandbox(sandbox: SandboxInfo): Promise<SandboxInfo> {
    const now = this.now();
    const info = { ...sandbox, createdAt: now.toISOString() };
    return this.store.createSandbox(info, buildSeed(toDateOnly(now)));
  }

  demoIdentity(role: Role): string {
    return role === 'admin' ? DEMO_ADMIN_ID : DEMO_MEMBER_ID;
  }

  // Members --------------------------------------------------------------------------------

  listMembers(sbx: string): Promise<Member[]> {
    return this.store.listMembers(sbx);
  }

  async getMember(sbx: string, id: string): Promise<Member> {
    return (await this.store.getMember(sbx, id)) ?? Promise.reject(notFound('Member'));
  }

  async createMember(sbx: string, input: { name: string; email: string; role: Role; title: string }): Promise<Member> {
    const members = await this.store.listMembers(sbx);
    this.assertUniqueEmail(members, input.email);
    return this.store.insertMember(sbx, {
      id: newId('mem'),
      name: input.name,
      email: input.email.toLowerCase(),
      role: input.role,
      title: input.title,
      color: MEMBER_COLORS[members.length % MEMBER_COLORS.length]!,
      createdAt: this.now().toISOString(),
    });
  }

  async updateMember(
    sbx: string,
    actor: Member,
    id: string,
    patch: Partial<{ name: string; email: string; role: Role; title: string }>,
  ): Promise<Member> {
    const members = await this.store.listMembers(sbx);
    const target = members.find((m) => m.id === id);
    if (!target) throw notFound('Member');
    if (patch.role && patch.role !== target.role) {
      if (id === actor.id) throw conflict('You cannot change your own role.');
      if (target.role === 'admin' && members.filter((m) => m.role === 'admin').length <= 1) {
        throw conflict('The workspace needs at least one admin.');
      }
    }
    if (patch.email) this.assertUniqueEmail(members, patch.email, id);
    return (await this.store.updateMember(sbx, id, {
      ...patch,
      ...(patch.email ? { email: patch.email.toLowerCase() } : {}),
    }))!;
  }

  async deleteMember(sbx: string, actor: Member, id: string): Promise<void> {
    if (id === actor.id) throw conflict('You cannot remove yourself.');
    if (id === DEMO_ADMIN_ID || id === DEMO_MEMBER_ID) {
      throw conflict('The demo sign-in accounts cannot be removed. Use "Reset demo" to start over.');
    }
    if (!(await this.store.deleteMember(sbx, id))) throw notFound('Member');
  }

  private assertUniqueEmail(members: Member[], email: string, exceptId?: string): void {
    const taken = members.some((m) => m.id !== exceptId && m.email.toLowerCase() === email.toLowerCase());
    if (taken) {
      throw conflict('A member with that email already exists.', [
        { path: 'email', message: 'A member with that email already exists.' },
      ]);
    }
  }

  // Projects and columns -------------------------------------------------------------------

  listProjects(sbx: string): Promise<Project[]> {
    return this.store.listProjects(sbx);
  }

  async getProject(sbx: string, id: string): Promise<Project> {
    return (await this.store.getProject(sbx, id)) ?? Promise.reject(notFound('Project'));
  }

  async createProject(sbx: string, input: { name: string; description: string; color?: string }): Promise<Project> {
    const projects = await this.store.listProjects(sbx);
    if (projects.some((p) => p.name.toLowerCase() === input.name.toLowerCase())) {
      throw conflict('A project with that name already exists.', [
        { path: 'name', message: 'A project with that name already exists.' },
      ]);
    }
    const project: Project = {
      id: newId('prj'),
      name: input.name,
      key: this.projectKey(input.name, projects),
      description: input.description,
      color: input.color ?? PROJECT_COLORS[projects.length % PROJECT_COLORS.length]!,
      createdAt: this.now().toISOString(),
    };
    const columns = DEFAULT_COLUMNS.map(([name, category], position) => ({
      id: newId('col'),
      projectId: project.id,
      name,
      category,
      position,
    }));
    return this.store.insertProject(sbx, project, columns);
  }

  async updateProject(
    sbx: string,
    id: string,
    patch: Partial<{ name: string; description: string; color: string }>,
  ): Promise<Project> {
    if (patch.name) {
      const projects = await this.store.listProjects(sbx);
      if (projects.some((p) => p.id !== id && p.name.toLowerCase() === patch.name!.toLowerCase())) {
        throw conflict('A project with that name already exists.');
      }
    }
    return (await this.store.updateProject(sbx, id, patch)) ?? Promise.reject(notFound('Project'));
  }

  async deleteProject(sbx: string, actor: Member, id: string): Promise<void> {
    if (actor.role !== 'admin') throw forbidden('Only admins can delete projects.');
    if (!(await this.store.deleteProject(sbx, id))) throw notFound('Project');
  }

  private projectKey(name: string, projects: Project[]): string {
    const words = name
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .split(/\s+/)
      .filter(Boolean);
    let base = (words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? 'PRJ')).slice(0, 4);
    if (base.length < 2) base = `${base}PRJ`.slice(0, 3);
    const taken = new Set(projects.map((p) => p.key));
    let key = base;
    for (let i = 2; taken.has(key); i++) key = `${base}${i}`;
    return key;
  }

  async getBoard(sbx: string, projectId: string): Promise<BoardDto> {
    const [project, columns, tasks, counts] = await Promise.all([
      this.getProject(sbx, projectId),
      this.store.listColumns(sbx, projectId),
      this.store.listTasks(sbx, { projectId }),
      this.store.commentCounts(sbx),
    ]);
    return { project, columns, tasks: tasks.map((t) => ({ ...t, commentCount: counts.get(t.id) ?? 0 })) };
  }

  async listColumns(sbx: string, projectId: string): Promise<BoardColumn[]> {
    await this.getProject(sbx, projectId);
    return this.store.listColumns(sbx, projectId);
  }

  async createColumn(
    sbx: string,
    projectId: string,
    input: { name: string; category: ColumnCategory },
  ): Promise<BoardColumn> {
    const columns = await this.listColumns(sbx, projectId);
    if (columns.some((c) => c.name.toLowerCase() === input.name.toLowerCase())) {
      throw conflict('This board already has a column with that name.');
    }
    if (columns.length >= 8) throw conflict('A board can have at most 8 columns.');
    return this.store.insertColumn(sbx, {
      id: newId('col'),
      projectId,
      name: input.name,
      category: input.category,
      position: columns.length,
    });
  }

  async updateColumn(
    sbx: string,
    id: string,
    patch: Partial<{ name: string; category: ColumnCategory; position: number }>,
  ): Promise<BoardColumn> {
    const column = await this.store.getColumn(sbx, id);
    if (!column) throw notFound('Column');
    const siblings = await this.store.listColumns(sbx, column.projectId);
    if (patch.name && siblings.some((c) => c.id !== id && c.name.toLowerCase() === patch.name!.toLowerCase())) {
      throw conflict('This board already has a column with that name.');
    }
    if (patch.position !== undefined && patch.position !== column.position) {
      const order = siblings.filter((c) => c.id !== id);
      order.splice(Math.min(patch.position, order.length), 0, column);
      await Promise.all(
        order.map((c, i) =>
          c.position === i || c.id === id ? null : this.store.updateColumn(sbx, c.id, { position: i }),
        ),
      );
      patch = { ...patch, position: order.indexOf(column) };
    }
    return (await this.store.updateColumn(sbx, id, patch))!;
  }

  async deleteColumn(sbx: string, actor: Member, id: string): Promise<void> {
    if (actor.role !== 'admin') throw forbidden('Only admins can delete columns.');
    const column = await this.store.getColumn(sbx, id);
    if (!column) throw notFound('Column');
    const tasks = await this.store.listTasks(sbx, { columnId: id });
    if (tasks.length) throw conflict('Move or delete the tasks in this column first.');
    await this.store.deleteColumn(sbx, id);
  }

  // Tasks ----------------------------------------------------------------------------------

  async listTasks(sbx: string, filter: TaskFilter): Promise<TaskDto[]> {
    const [tasks, counts] = await Promise.all([this.store.listTasks(sbx, filter), this.store.commentCounts(sbx)]);
    return tasks.map((t) => ({ ...t, commentCount: counts.get(t.id) ?? 0 }));
  }

  async getTask(sbx: string, id: string): Promise<TaskDto> {
    const task = await this.store.getTask(sbx, id);
    if (!task) throw notFound('Task');
    const counts = await this.store.commentCounts(sbx);
    return { ...task, commentCount: counts.get(id) ?? 0 };
  }

  async createTask(sbx: string, actor: Member, input: TaskCreateInput): Promise<TaskDto> {
    await this.getProject(sbx, input.projectId);
    const columns = await this.store.listColumns(sbx, input.projectId);
    const column = input.columnId ? columns.find((c) => c.id === input.columnId) : columns[0];
    if (!column)
      throw badRequest('That column does not belong to this project.', [
        { path: 'columnId', message: 'Unknown column.' },
      ]);
    const boardTasks = await this.store.listTasks(sbx, { projectId: input.projectId });
    this.assertUniqueTitle(boardTasks, input.title);
    if (input.assigneeId) await this.getMember(sbx, input.assigneeId);
    const now = this.now().toISOString();
    const task = await this.store.insertTask(sbx, {
      id: newId('tsk'),
      projectId: input.projectId,
      columnId: column.id,
      position: boardTasks.filter((t) => t.columnId === column.id).length,
      title: input.title,
      description: input.description,
      assigneeId: input.assigneeId,
      priority: input.priority,
      labels: dedupeLabels(input.labels),
      startDate: input.startDate,
      dueDate: input.dueDate,
      createdBy: actor.id,
      createdAt: now,
      updatedAt: now,
    });
    return { ...task, commentCount: 0 };
  }

  async updateTask(sbx: string, id: string, patch: TaskUpdateInput): Promise<TaskDto> {
    const task = await this.store.getTask(sbx, id);
    if (!task) throw notFound('Task');
    if (patch.title && patch.title.toLowerCase() !== task.title.toLowerCase()) {
      this.assertUniqueTitle(await this.store.listTasks(sbx, { projectId: task.projectId }), patch.title, id);
    }
    if (patch.assigneeId) await this.getMember(sbx, patch.assigneeId);
    const startDate = patch.startDate !== undefined ? patch.startDate : task.startDate;
    const dueDate = patch.dueDate !== undefined ? patch.dueDate : task.dueDate;
    if (startDate && dueDate && startDate > dueDate) {
      throw badRequest('Start date must be on or before the due date.', [
        { path: 'startDate', message: 'Start date must be on or before the due date.' },
      ]);
    }
    await this.store.updateTask(sbx, id, {
      ...patch,
      ...(patch.labels ? { labels: dedupeLabels(patch.labels) } : {}),
      updatedAt: this.now().toISOString(),
    });
    return this.getTask(sbx, id);
  }

  async deleteTask(sbx: string, id: string): Promise<void> {
    if (!(await this.store.deleteTask(sbx, id))) throw notFound('Task');
  }

  /**
   * Moves a task to `position` within `columnId` (same or another column of the same board)
   * and renumbers the affected columns so positions stay contiguous.
   */
  async moveTask(sbx: string, id: string, columnId: string, position: number): Promise<TaskDto> {
    const task = await this.store.getTask(sbx, id);
    if (!task) throw notFound('Task');
    const target = await this.store.getColumn(sbx, columnId);
    if (!target || target.projectId !== task.projectId) {
      throw badRequest('Tasks can only move between columns of the same board.', [
        { path: 'columnId', message: 'Unknown column for this board.' },
      ]);
    }
    const boardTasks = await this.store.listTasks(sbx, { projectId: task.projectId });
    const source = boardTasks.filter((t) => t.columnId === task.columnId && t.id !== id);
    const dest = task.columnId === columnId ? source : boardTasks.filter((t) => t.columnId === columnId);
    dest.splice(Math.min(position, dest.length), 0, task);

    const updates: PositionUpdate[] = [];
    const renumber = (list: Task[], col: string) =>
      list.forEach((t, i) => {
        if (t.position !== i || t.columnId !== col) updates.push({ id: t.id, columnId: col, position: i });
      });
    renumber(dest, columnId);
    if (task.columnId !== columnId) renumber(source, task.columnId);
    await this.store.setTaskPositions(sbx, updates);
    await this.store.updateTask(sbx, id, { updatedAt: this.now().toISOString() });
    return this.getTask(sbx, id);
  }

  private assertUniqueTitle(boardTasks: Task[], title: string, exceptId?: string): void {
    const clash = boardTasks.some(
      (t) => t.id !== exceptId && t.title.trim().toLowerCase() === title.trim().toLowerCase(),
    );
    if (clash) {
      throw conflict('A task with this title already exists on this board.', [
        { path: 'title', message: 'A task with this title already exists on this board.' },
      ]);
    }
  }

  async search(sbx: string, q: string, limit: number): Promise<SearchHit[]> {
    const [hits, projects, columns] = await Promise.all([
      this.store.searchTasks(sbx, q, limit),
      this.store.listProjects(sbx),
      this.store.listAllColumns(sbx),
    ]);
    const projectName = new Map(projects.map((p) => [p.id, p.name]));
    const columnName = new Map(columns.map((c) => [c.id, c.name]));
    return hits.map((t) => ({
      id: t.id,
      title: t.title,
      projectId: t.projectId,
      projectName: projectName.get(t.projectId) ?? '',
      columnName: columnName.get(t.columnId) ?? '',
      assigneeId: t.assigneeId,
      priority: t.priority,
    }));
  }

  // Comments -------------------------------------------------------------------------------

  async listComments(sbx: string, taskId: string): Promise<Comment[]> {
    await this.getTask(sbx, taskId);
    return this.store.listComments(sbx, taskId);
  }

  async addComment(sbx: string, actor: Member, taskId: string, body: string): Promise<Comment> {
    await this.getTask(sbx, taskId);
    return this.store.insertComment(sbx, {
      id: newId('cmt'),
      taskId,
      authorId: actor.id,
      body,
      createdAt: this.now().toISOString(),
    });
  }

  async deleteComment(sbx: string, actor: Member, id: string): Promise<void> {
    const comment = await this.store.getComment(sbx, id);
    if (!comment) throw notFound('Comment');
    if (comment.authorId !== actor.id && actor.role !== 'admin') {
      throw forbidden('You can only delete your own comments.');
    }
    await this.store.deleteComment(sbx, id);
  }

  // Dashboard ------------------------------------------------------------------------------

  async dashboard(sbx: string, today: string | undefined, projectId?: string): Promise<Dashboard> {
    const [tasks, columns, members, projects] = await Promise.all([
      this.store.listTasks(sbx, projectId ? { projectId } : {}),
      this.store.listAllColumns(sbx),
      this.store.listMembers(sbx),
      this.store.listProjects(sbx),
    ]);
    return buildDashboard(today ?? toDateOnly(this.now()), tasks, columns, members, projects);
  }
}
