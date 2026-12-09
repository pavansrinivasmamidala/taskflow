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

/**
 * Persistence boundary. Every call is scoped to a sandbox id so visitors never see
 * each other's data. Business rules live in the service layer, not here.
 */
export interface Store {
  readonly kind: 'memory' | 'postgres';
  init(): Promise<void>;
  close(): Promise<void>;

  getSandbox(id: string): Promise<SandboxInfo | null>;
  /** Creates (or replaces) a sandbox and fills it with seed data. */
  createSandbox(info: SandboxInfo, data: SeedData): Promise<SandboxInfo>;
  deleteSandbox(id: string): Promise<void>;
  purgeExpired(now: Date): Promise<number>;

  listMembers(sbx: string): Promise<Member[]>;
  getMember(sbx: string, id: string): Promise<Member | null>;
  insertMember(sbx: string, member: Member): Promise<Member>;
  updateMember(sbx: string, id: string, patch: MemberPatch): Promise<Member | null>;
  /** Deletes the member and unassigns their tasks. */
  deleteMember(sbx: string, id: string): Promise<boolean>;

  listProjects(sbx: string): Promise<Project[]>;
  getProject(sbx: string, id: string): Promise<Project | null>;
  insertProject(sbx: string, project: Project, columns: BoardColumn[]): Promise<Project>;
  updateProject(sbx: string, id: string, patch: ProjectPatch): Promise<Project | null>;
  /** Deletes the project with its columns, tasks and comments. */
  deleteProject(sbx: string, id: string): Promise<boolean>;

  listColumns(sbx: string, projectId: string): Promise<BoardColumn[]>;
  listAllColumns(sbx: string): Promise<BoardColumn[]>;
  getColumn(sbx: string, id: string): Promise<BoardColumn | null>;
  insertColumn(sbx: string, column: BoardColumn): Promise<BoardColumn>;
  updateColumn(sbx: string, id: string, patch: ColumnPatch): Promise<BoardColumn | null>;
  deleteColumn(sbx: string, id: string): Promise<boolean>;

  /** Ordered by project, then column position, then task position. */
  listTasks(sbx: string, filter?: TaskFilter): Promise<Task[]>;
  getTask(sbx: string, id: string): Promise<Task | null>;
  insertTask(sbx: string, task: Task): Promise<Task>;
  updateTask(sbx: string, id: string, patch: TaskPatch): Promise<Task | null>;
  deleteTask(sbx: string, id: string): Promise<boolean>;
  setTaskPositions(sbx: string, updates: PositionUpdate[]): Promise<void>;
  searchTasks(sbx: string, query: string, limit: number): Promise<Task[]>;
  commentCounts(sbx: string): Promise<Map<string, number>>;

  listComments(sbx: string, taskId: string): Promise<Comment[]>;
  getComment(sbx: string, id: string): Promise<Comment | null>;
  insertComment(sbx: string, comment: Comment): Promise<Comment>;
  deleteComment(sbx: string, id: string): Promise<boolean>;
}

export function compareTasks(columnPosition: Map<string, number>) {
  return (a: Task, b: Task): number =>
    a.projectId.localeCompare(b.projectId) ||
    (columnPosition.get(a.columnId) ?? 0) - (columnPosition.get(b.columnId) ?? 0) ||
    a.position - b.position ||
    a.createdAt.localeCompare(b.createdAt);
}
