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
import { migrate, type Db, type Queryable } from './db';
import type { Store } from './store';

type Row = Record<string, unknown>;

const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());
const dateOrNull = (v: unknown): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);

const toSandbox = (r: Row): SandboxInfo => ({
  id: String(r['id']),
  createdAt: iso(r['created_at']),
  expiresAt: iso(r['expires_at']),
});
const toMember = (r: Row): Member => ({
  id: String(r['id']),
  name: String(r['name']),
  email: String(r['email']),
  role: r['role'] as Member['role'],
  title: String(r['title']),
  color: String(r['color']),
  createdAt: iso(r['created_at']),
});
const toProject = (r: Row): Project => ({
  id: String(r['id']),
  name: String(r['name']),
  key: String(r['key']),
  description: String(r['description']),
  color: String(r['color']),
  createdAt: iso(r['created_at']),
});
const toColumn = (r: Row): BoardColumn => ({
  id: String(r['id']),
  projectId: String(r['project_id']),
  name: String(r['name']),
  category: r['category'] as BoardColumn['category'],
  position: Number(r['position']),
});
const toTask = (r: Row): Task => ({
  id: String(r['id']),
  projectId: String(r['project_id']),
  columnId: String(r['column_id']),
  position: Number(r['position']),
  title: String(r['title']),
  description: String(r['description']),
  assigneeId: r['assignee_id'] == null ? null : String(r['assignee_id']),
  priority: r['priority'] as Task['priority'],
  labels: (typeof r['labels'] === 'string' ? JSON.parse(r['labels']) : r['labels']) as string[],
  startDate: dateOrNull(r['start_date']),
  dueDate: dateOrNull(r['due_date']),
  createdBy: String(r['created_by']),
  createdAt: iso(r['created_at']),
  updatedAt: iso(r['updated_at']),
});
const toComment = (r: Row): Comment => ({
  id: String(r['id']),
  taskId: String(r['task_id']),
  authorId: String(r['author_id']),
  body: String(r['body']),
  createdAt: iso(r['created_at']),
});

const TASK_COLS = `t.id, t.project_id, t.column_id, t.position, t.title, t.description, t.assignee_id,
  t.priority, t.labels, t.start_date::text as start_date, t.due_date::text as due_date, t.created_by,
  t.created_at, t.updated_at`;

/** Builds `set a = $n, b = $n+1` from a camelCase patch using an explicit column map. */
function setClause(
  patch: Record<string, unknown>,
  columns: Record<string, string>,
  startAt: number,
): { sql: string; values: unknown[] } {
  const parts: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(columns)) {
    if (patch[key] === undefined) continue;
    values.push(key === 'labels' ? JSON.stringify(patch[key]) : patch[key]);
    parts.push(`${column} = $${startAt + values.length - 1}`);
  }
  return { sql: parts.join(', '), values };
}

export class PostgresStore implements Store {
  readonly kind = 'postgres' as const;
  private ready: Promise<void> | null = null;

  constructor(private readonly db: Db) {}

  init(): Promise<void> {
    this.ready ??= migrate(this.db, (m) => console.info(`[db] ${m}`)).then(() => undefined);
    return this.ready;
  }

  close(): Promise<void> {
    return this.db.close();
  }

  async getSandbox(id: string): Promise<SandboxInfo | null> {
    const { rows } = await this.db.query('select * from sandboxes where id = $1', [id]);
    return rows[0] ? toSandbox(rows[0]) : null;
  }

  async createSandbox(info: SandboxInfo, data: SeedData): Promise<SandboxInfo> {
    await this.db.transaction(async (tx) => {
      await tx.query('delete from sandboxes where id = $1', [info.id]);
      await tx.query('insert into sandboxes (id, created_at, expires_at) values ($1, $2, $3)', [
        info.id,
        info.createdAt,
        info.expiresAt,
      ]);
      await bulkInsert(tx, info.id, data);
    });
    return info;
  }

  async deleteSandbox(id: string): Promise<void> {
    await this.db.query('delete from sandboxes where id = $1', [id]);
  }

  async purgeExpired(now: Date): Promise<number> {
    const { rows } = await this.db.query('delete from sandboxes where expires_at < $1 returning id', [
      now.toISOString(),
    ]);
    return rows.length;
  }

  // Members
  async listMembers(sbx: string): Promise<Member[]> {
    const { rows } = await this.db.query('select * from members where sandbox_id = $1 order by name', [sbx]);
    return rows.map(toMember);
  }
  async getMember(sbx: string, id: string): Promise<Member | null> {
    const { rows } = await this.db.query('select * from members where sandbox_id = $1 and id = $2', [sbx, id]);
    return rows[0] ? toMember(rows[0]) : null;
  }
  async insertMember(sbx: string, m: Member): Promise<Member> {
    const { rows } = await this.db.query(
      `insert into members (sandbox_id, id, name, email, role, title, color, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning *`,
      [sbx, m.id, m.name, m.email, m.role, m.title, m.color, m.createdAt],
    );
    return toMember(rows[0]!);
  }
  async updateMember(sbx: string, id: string, patch: MemberPatch): Promise<Member | null> {
    const set = setClause(patch, { name: 'name', email: 'email', role: 'role', title: 'title' }, 3);
    if (!set.values.length) return this.getMember(sbx, id);
    const { rows } = await this.db.query(
      `update members set ${set.sql} where sandbox_id = $1 and id = $2 returning *`,
      [sbx, id, ...set.values],
    );
    return rows[0] ? toMember(rows[0]) : null;
  }
  async deleteMember(sbx: string, id: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx.query('update tasks set assignee_id = null where sandbox_id = $1 and assignee_id = $2', [sbx, id]);
      const { rows } = await tx.query('delete from members where sandbox_id = $1 and id = $2 returning id', [sbx, id]);
      return rows.length > 0;
    });
  }

  // Projects
  async listProjects(sbx: string): Promise<Project[]> {
    const { rows } = await this.db.query('select * from projects where sandbox_id = $1 order by created_at, id', [sbx]);
    return rows.map(toProject);
  }
  async getProject(sbx: string, id: string): Promise<Project | null> {
    const { rows } = await this.db.query('select * from projects where sandbox_id = $1 and id = $2', [sbx, id]);
    return rows[0] ? toProject(rows[0]) : null;
  }
  async insertProject(sbx: string, p: Project, columns: BoardColumn[]): Promise<Project> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `insert into projects (sandbox_id, id, name, key, description, color, created_at)
         values ($1, $2, $3, $4, $5, $6, $7) returning *`,
        [sbx, p.id, p.name, p.key, p.description, p.color, p.createdAt],
      );
      await insertColumns(tx, sbx, columns);
      return toProject(rows[0]!);
    });
  }
  async updateProject(sbx: string, id: string, patch: ProjectPatch): Promise<Project | null> {
    const set = setClause(patch, { name: 'name', description: 'description', color: 'color' }, 3);
    if (!set.values.length) return this.getProject(sbx, id);
    const { rows } = await this.db.query(
      `update projects set ${set.sql} where sandbox_id = $1 and id = $2 returning *`,
      [sbx, id, ...set.values],
    );
    return rows[0] ? toProject(rows[0]) : null;
  }
  async deleteProject(sbx: string, id: string): Promise<boolean> {
    const { rows } = await this.db.query('delete from projects where sandbox_id = $1 and id = $2 returning id', [
      sbx,
      id,
    ]);
    return rows.length > 0;
  }

  // Columns
  async listColumns(sbx: string, projectId: string): Promise<BoardColumn[]> {
    const { rows } = await this.db.query(
      'select * from board_columns where sandbox_id = $1 and project_id = $2 order by position, id',
      [sbx, projectId],
    );
    return rows.map(toColumn);
  }
  async listAllColumns(sbx: string): Promise<BoardColumn[]> {
    const { rows } = await this.db.query(
      'select * from board_columns where sandbox_id = $1 order by project_id, position, id',
      [sbx],
    );
    return rows.map(toColumn);
  }
  async getColumn(sbx: string, id: string): Promise<BoardColumn | null> {
    const { rows } = await this.db.query('select * from board_columns where sandbox_id = $1 and id = $2', [sbx, id]);
    return rows[0] ? toColumn(rows[0]) : null;
  }
  async insertColumn(sbx: string, column: BoardColumn): Promise<BoardColumn> {
    await insertColumns(this.db, sbx, [column]);
    return column;
  }
  async updateColumn(sbx: string, id: string, patch: ColumnPatch): Promise<BoardColumn | null> {
    const set = setClause(patch, { name: 'name', category: 'category', position: 'position' }, 3);
    if (!set.values.length) return this.getColumn(sbx, id);
    const { rows } = await this.db.query(
      `update board_columns set ${set.sql} where sandbox_id = $1 and id = $2 returning *`,
      [sbx, id, ...set.values],
    );
    return rows[0] ? toColumn(rows[0]) : null;
  }
  async deleteColumn(sbx: string, id: string): Promise<boolean> {
    const { rows } = await this.db.query('delete from board_columns where sandbox_id = $1 and id = $2 returning id', [
      sbx,
      id,
    ]);
    return rows.length > 0;
  }

  // Tasks
  async listTasks(sbx: string, filter: TaskFilter = {}): Promise<Task[]> {
    const where = ['t.sandbox_id = $1'];
    const params: unknown[] = [sbx];
    if (filter.projectId) {
      params.push(filter.projectId);
      where.push(`t.project_id = $${params.length}`);
    }
    if (filter.columnId) {
      params.push(filter.columnId);
      where.push(`t.column_id = $${params.length}`);
    }
    if (filter.assigneeId) {
      params.push(filter.assigneeId);
      where.push(`t.assignee_id = $${params.length}`);
    }
    const { rows } = await this.db.query(
      `select ${TASK_COLS} from tasks t
       join board_columns c on c.sandbox_id = t.sandbox_id and c.id = t.column_id
       where ${where.join(' and ')}
       order by t.project_id, c.position, t.position, t.created_at`,
      params,
    );
    return rows.map(toTask);
  }
  async getTask(sbx: string, id: string): Promise<Task | null> {
    const { rows } = await this.db.query(`select ${TASK_COLS} from tasks t where t.sandbox_id = $1 and t.id = $2`, [
      sbx,
      id,
    ]);
    return rows[0] ? toTask(rows[0]) : null;
  }
  async insertTask(sbx: string, task: Task): Promise<Task> {
    await insertTasks(this.db, sbx, [task]);
    return (await this.getTask(sbx, task.id))!;
  }
  async updateTask(sbx: string, id: string, patch: TaskPatch): Promise<Task | null> {
    const set = setClause(
      patch,
      {
        title: 'title',
        description: 'description',
        assigneeId: 'assignee_id',
        priority: 'priority',
        labels: 'labels',
        startDate: 'start_date',
        dueDate: 'due_date',
        columnId: 'column_id',
        position: 'position',
        updatedAt: 'updated_at',
      },
      3,
    );
    if (!set.values.length) return this.getTask(sbx, id);
    const { rows } = await this.db.query(`update tasks set ${set.sql} where sandbox_id = $1 and id = $2 returning id`, [
      sbx,
      id,
      ...set.values,
    ]);
    return rows[0] ? this.getTask(sbx, id) : null;
  }
  async deleteTask(sbx: string, id: string): Promise<boolean> {
    const { rows } = await this.db.query('delete from tasks where sandbox_id = $1 and id = $2 returning id', [sbx, id]);
    return rows.length > 0;
  }
  async setTaskPositions(sbx: string, updates: PositionUpdate[]): Promise<void> {
    if (!updates.length) return;
    await this.db.query(
      `update tasks t set column_id = u.column_id, position = u.position
       from jsonb_to_recordset($2::jsonb) as u(id text, column_id text, position int)
       where t.sandbox_id = $1 and t.id = u.id`,
      [sbx, JSON.stringify(updates.map((u) => ({ id: u.id, column_id: u.columnId, position: u.position })))],
    );
  }
  async searchTasks(sbx: string, query: string, limit: number): Promise<Task[]> {
    const escaped = query.replace(/[\\%_]/g, (c) => `\\${c}`);
    const { rows } = await this.db.query(
      `select ${TASK_COLS} from tasks t
       where t.sandbox_id = $1
         and (t.title ilike $2 or t.description ilike $2 or t.labels::text ilike $2)
       order by case when t.title ilike $3 then 0 when t.title ilike $2 then 1 else 2 end, t.title
       limit $4`,
      [sbx, `%${escaped}%`, `${escaped}%`, limit],
    );
    return rows.map(toTask);
  }
  async commentCounts(sbx: string): Promise<Map<string, number>> {
    const { rows } = await this.db.query<{ task_id: string; n: string | number }>(
      'select task_id, count(*) as n from comments where sandbox_id = $1 group by task_id',
      [sbx],
    );
    return new Map(rows.map((r) => [r.task_id, Number(r.n)]));
  }

  // Comments
  async listComments(sbx: string, taskId: string): Promise<Comment[]> {
    const { rows } = await this.db.query(
      'select * from comments where sandbox_id = $1 and task_id = $2 order by created_at, id',
      [sbx, taskId],
    );
    return rows.map(toComment);
  }
  async getComment(sbx: string, id: string): Promise<Comment | null> {
    const { rows } = await this.db.query('select * from comments where sandbox_id = $1 and id = $2', [sbx, id]);
    return rows[0] ? toComment(rows[0]) : null;
  }
  async insertComment(sbx: string, c: Comment): Promise<Comment> {
    await insertComments(this.db, sbx, [c]);
    return c;
  }
  async deleteComment(sbx: string, id: string): Promise<boolean> {
    const { rows } = await this.db.query('delete from comments where sandbox_id = $1 and id = $2 returning id', [
      sbx,
      id,
    ]);
    return rows.length > 0;
  }
}

/* Bulk inserts use jsonb_to_recordset so seeding a sandbox is one statement per table. */

async function bulkInsert(q: Queryable, sbx: string, data: SeedData): Promise<void> {
  if (data.members.length) {
    await q.query(
      `insert into members (sandbox_id, id, name, email, role, title, color, created_at)
       select $1, x.id, x.name, x.email, x.role, x.title, x.color, x.created_at
       from jsonb_to_recordset($2::jsonb) as x(id text, name text, email text, role text, title text, color text, created_at timestamptz)`,
      [
        sbx,
        JSON.stringify(
          data.members.map((m) => ({
            id: m.id,
            name: m.name,
            email: m.email,
            role: m.role,
            title: m.title,
            color: m.color,
            created_at: m.createdAt,
          })),
        ),
      ],
    );
  }
  if (data.projects.length) {
    await q.query(
      `insert into projects (sandbox_id, id, name, key, description, color, created_at)
       select $1, x.id, x.name, x.key, x.description, x.color, x.created_at
       from jsonb_to_recordset($2::jsonb) as x(id text, name text, key text, description text, color text, created_at timestamptz)`,
      [
        sbx,
        JSON.stringify(
          data.projects.map((p) => ({
            id: p.id,
            name: p.name,
            key: p.key,
            description: p.description,
            color: p.color,
            created_at: p.createdAt,
          })),
        ),
      ],
    );
  }
  await insertColumns(q, sbx, data.columns);
  await insertTasks(q, sbx, data.tasks);
  await insertComments(q, sbx, data.comments);
}

async function insertColumns(q: Queryable, sbx: string, columns: BoardColumn[]): Promise<void> {
  if (!columns.length) return;
  await q.query(
    `insert into board_columns (sandbox_id, id, project_id, name, category, position)
     select $1, x.id, x.project_id, x.name, x.category, x.position
     from jsonb_to_recordset($2::jsonb) as x(id text, project_id text, name text, category text, position int)`,
    [
      sbx,
      JSON.stringify(
        columns.map((c) => ({
          id: c.id,
          project_id: c.projectId,
          name: c.name,
          category: c.category,
          position: c.position,
        })),
      ),
    ],
  );
}

async function insertTasks(q: Queryable, sbx: string, tasks: Task[]): Promise<void> {
  if (!tasks.length) return;
  await q.query(
    `insert into tasks (sandbox_id, id, project_id, column_id, position, title, description, assignee_id,
       priority, labels, start_date, due_date, created_by, created_at, updated_at)
     select $1, x.id, x.project_id, x.column_id, x.position, x.title, x.description, x.assignee_id,
       x.priority, x.labels, x.start_date, x.due_date, x.created_by, x.created_at, x.updated_at
     from jsonb_to_recordset($2::jsonb) as x(id text, project_id text, column_id text, position int,
       title text, description text, assignee_id text, priority text, labels jsonb, start_date date,
       due_date date, created_by text, created_at timestamptz, updated_at timestamptz)`,
    [
      sbx,
      JSON.stringify(
        tasks.map((t) => ({
          id: t.id,
          project_id: t.projectId,
          column_id: t.columnId,
          position: t.position,
          title: t.title,
          description: t.description,
          assignee_id: t.assigneeId,
          priority: t.priority,
          labels: t.labels,
          start_date: t.startDate,
          due_date: t.dueDate,
          created_by: t.createdBy,
          created_at: t.createdAt,
          updated_at: t.updatedAt,
        })),
      ),
    ],
  );
}

async function insertComments(q: Queryable, sbx: string, comments: Comment[]): Promise<void> {
  if (!comments.length) return;
  await q.query(
    `insert into comments (sandbox_id, id, task_id, author_id, body, created_at)
     select $1, x.id, x.task_id, x.author_id, x.body, x.created_at
     from jsonb_to_recordset($2::jsonb) as x(id text, task_id text, author_id text, body text, created_at timestamptz)`,
    [
      sbx,
      JSON.stringify(
        comments.map((c) => ({
          id: c.id,
          task_id: c.taskId,
          author_id: c.authorId,
          body: c.body,
          created_at: c.createdAt,
        })),
      ),
    ],
  );
}
