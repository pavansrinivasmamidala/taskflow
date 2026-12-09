import type {
  BoardColumn,
  ColumnPatch,
  Comment,
  Member,
  MemberPatch,
  PositionUpdate,
  Project,
  ProjectPatch,
  SandboxInfo,
  SeedData,
  Task,
  TaskFilter,
  TaskPatch,
} from '../types';
import { compareTasks, type Store } from './store';

interface SandboxState extends SeedData {
  info: SandboxInfo;
}

const clone = <T>(value: T): T => structuredClone(value);

/**
 * In-memory store used for local dev, CI and as a fallback when DATABASE_URL is unset.
 * Data lives only as long as the process, so a serverless deploy without a database
 * resets sandboxes whenever an instance is recycled (the UI shows a banner for that).
 */
export class MemoryStore implements Store {
  readonly kind = 'memory' as const;
  private readonly sandboxes = new Map<string, SandboxState>();

  async init(): Promise<void> {}
  async close(): Promise<void> {
    this.sandboxes.clear();
  }

  private state(sbx: string): SandboxState {
    const state = this.sandboxes.get(sbx);
    if (!state) throw new Error(`Unknown sandbox ${sbx}`);
    return state;
  }

  async getSandbox(id: string): Promise<SandboxInfo | null> {
    const s = this.sandboxes.get(id);
    return s ? clone(s.info) : null;
  }

  async createSandbox(info: SandboxInfo, data: SeedData): Promise<SandboxInfo> {
    this.sandboxes.set(info.id, { info: clone(info), ...clone(data) });
    return clone(info);
  }

  async deleteSandbox(id: string): Promise<void> {
    this.sandboxes.delete(id);
  }

  async purgeExpired(now: Date): Promise<number> {
    let removed = 0;
    for (const [id, s] of this.sandboxes) {
      if (new Date(s.info.expiresAt) < now) {
        this.sandboxes.delete(id);
        removed++;
      }
    }
    return removed;
  }

  // Members
  async listMembers(sbx: string): Promise<Member[]> {
    return clone(this.state(sbx).members).sort((a, b) => a.name.localeCompare(b.name));
  }
  async getMember(sbx: string, id: string): Promise<Member | null> {
    const m = this.state(sbx).members.find((x) => x.id === id);
    return m ? clone(m) : null;
  }
  async insertMember(sbx: string, member: Member): Promise<Member> {
    this.state(sbx).members.push(clone(member));
    return clone(member);
  }
  async updateMember(sbx: string, id: string, patch: MemberPatch): Promise<Member | null> {
    const m = this.state(sbx).members.find((x) => x.id === id);
    if (!m) return null;
    Object.assign(m, patch);
    return clone(m);
  }
  async deleteMember(sbx: string, id: string): Promise<boolean> {
    const s = this.state(sbx);
    const before = s.members.length;
    s.members = s.members.filter((m) => m.id !== id);
    s.tasks.forEach((t) => {
      if (t.assigneeId === id) t.assigneeId = null;
    });
    return s.members.length < before;
  }

  // Projects
  async listProjects(sbx: string): Promise<Project[]> {
    return clone(this.state(sbx).projects).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async getProject(sbx: string, id: string): Promise<Project | null> {
    const p = this.state(sbx).projects.find((x) => x.id === id);
    return p ? clone(p) : null;
  }
  async insertProject(sbx: string, project: Project, columns: BoardColumn[]): Promise<Project> {
    const s = this.state(sbx);
    s.projects.push(clone(project));
    s.columns.push(...clone(columns));
    return clone(project);
  }
  async updateProject(sbx: string, id: string, patch: ProjectPatch): Promise<Project | null> {
    const p = this.state(sbx).projects.find((x) => x.id === id);
    if (!p) return null;
    Object.assign(p, patch);
    return clone(p);
  }
  async deleteProject(sbx: string, id: string): Promise<boolean> {
    const s = this.state(sbx);
    const before = s.projects.length;
    s.projects = s.projects.filter((p) => p.id !== id);
    const taskIds = new Set(s.tasks.filter((t) => t.projectId === id).map((t) => t.id));
    s.columns = s.columns.filter((c) => c.projectId !== id);
    s.tasks = s.tasks.filter((t) => t.projectId !== id);
    s.comments = s.comments.filter((c) => !taskIds.has(c.taskId));
    return s.projects.length < before;
  }

  // Columns
  async listColumns(sbx: string, projectId: string): Promise<BoardColumn[]> {
    return clone(this.state(sbx).columns.filter((c) => c.projectId === projectId)).sort(
      (a, b) => a.position - b.position,
    );
  }
  async listAllColumns(sbx: string): Promise<BoardColumn[]> {
    return clone(this.state(sbx).columns).sort(
      (a, b) => a.projectId.localeCompare(b.projectId) || a.position - b.position,
    );
  }
  async getColumn(sbx: string, id: string): Promise<BoardColumn | null> {
    const c = this.state(sbx).columns.find((x) => x.id === id);
    return c ? clone(c) : null;
  }
  async insertColumn(sbx: string, column: BoardColumn): Promise<BoardColumn> {
    this.state(sbx).columns.push(clone(column));
    return clone(column);
  }
  async updateColumn(sbx: string, id: string, patch: ColumnPatch): Promise<BoardColumn | null> {
    const c = this.state(sbx).columns.find((x) => x.id === id);
    if (!c) return null;
    Object.assign(c, patch);
    return clone(c);
  }
  async deleteColumn(sbx: string, id: string): Promise<boolean> {
    const s = this.state(sbx);
    const before = s.columns.length;
    s.columns = s.columns.filter((c) => c.id !== id);
    const taskIds = new Set(s.tasks.filter((t) => t.columnId === id).map((t) => t.id));
    s.tasks = s.tasks.filter((t) => t.columnId !== id);
    s.comments = s.comments.filter((c) => !taskIds.has(c.taskId));
    return s.columns.length < before;
  }

  // Tasks
  async listTasks(sbx: string, filter: TaskFilter = {}): Promise<Task[]> {
    const s = this.state(sbx);
    const colPos = new Map(s.columns.map((c) => [c.id, c.position]));
    return clone(
      s.tasks.filter(
        (t) =>
          (!filter.projectId || t.projectId === filter.projectId) &&
          (!filter.columnId || t.columnId === filter.columnId) &&
          (!filter.assigneeId || t.assigneeId === filter.assigneeId),
      ),
    ).sort(compareTasks(colPos));
  }
  async getTask(sbx: string, id: string): Promise<Task | null> {
    const t = this.state(sbx).tasks.find((x) => x.id === id);
    return t ? clone(t) : null;
  }
  async insertTask(sbx: string, task: Task): Promise<Task> {
    this.state(sbx).tasks.push(clone(task));
    return clone(task);
  }
  async updateTask(sbx: string, id: string, patch: TaskPatch): Promise<Task | null> {
    const t = this.state(sbx).tasks.find((x) => x.id === id);
    if (!t) return null;
    Object.assign(t, clone(patch));
    return clone(t);
  }
  async deleteTask(sbx: string, id: string): Promise<boolean> {
    const s = this.state(sbx);
    const before = s.tasks.length;
    s.tasks = s.tasks.filter((t) => t.id !== id);
    s.comments = s.comments.filter((c) => c.taskId !== id);
    return s.tasks.length < before;
  }
  async setTaskPositions(sbx: string, updates: PositionUpdate[]): Promise<void> {
    const byId = new Map(this.state(sbx).tasks.map((t) => [t.id, t]));
    for (const u of updates) {
      const t = byId.get(u.id);
      if (t) {
        t.columnId = u.columnId;
        t.position = u.position;
      }
    }
  }
  async searchTasks(sbx: string, query: string, limit: number): Promise<Task[]> {
    const q = query.toLowerCase();
    const all = await this.listTasks(sbx);
    return all
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.labels.some((l) => l.toLowerCase().includes(q)),
      )
      .sort((a, b) => rank(a, q) - rank(b, q) || a.title.localeCompare(b.title))
      .slice(0, limit);
  }
  async commentCounts(sbx: string): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const c of this.state(sbx).comments) counts.set(c.taskId, (counts.get(c.taskId) ?? 0) + 1);
    return counts;
  }

  // Comments
  async listComments(sbx: string, taskId: string): Promise<Comment[]> {
    return clone(this.state(sbx).comments.filter((c) => c.taskId === taskId)).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
  }
  async getComment(sbx: string, id: string): Promise<Comment | null> {
    const c = this.state(sbx).comments.find((x) => x.id === id);
    return c ? clone(c) : null;
  }
  async insertComment(sbx: string, comment: Comment): Promise<Comment> {
    this.state(sbx).comments.push(clone(comment));
    return clone(comment);
  }
  async deleteComment(sbx: string, id: string): Promise<boolean> {
    const s = this.state(sbx);
    const before = s.comments.length;
    s.comments = s.comments.filter((c) => c.id !== id);
    return s.comments.length < before;
  }
}

/** Title matches rank above description/label matches. */
function rank(task: Task, q: string): number {
  const title = task.title.toLowerCase();
  if (title.startsWith(q)) return 0;
  if (title.includes(q)) return 1;
  return 2;
}
