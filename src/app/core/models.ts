export type Role = 'admin' | 'member';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type ColumnCategory = 'todo' | 'in_progress' | 'review' | 'done';

export const PRIORITIES: readonly Priority[] = ['urgent', 'high', 'medium', 'low'];
export const PRIORITY_LABELS: Record<Priority, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};
export const CATEGORY_LABELS: Record<ColumnCategory, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  review: 'Review',
  done: 'Done',
};

export interface Member {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  color: string;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description: string;
  color: string;
  createdAt: string;
}

export interface BoardColumn {
  id: string;
  projectId: string;
  name: string;
  category: ColumnCategory;
  position: number;
}

export interface Task {
  id: string;
  projectId: string;
  columnId: string;
  position: number;
  title: string;
  description: string;
  assigneeId: string | null;
  priority: Priority;
  labels: string[];
  startDate: string | null;
  dueDate: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
}

export interface TaskInput {
  title: string;
  description: string;
  assigneeId: string | null;
  priority: Priority;
  labels: string[];
  startDate: string | null;
  dueDate: string | null;
}

export interface TaskCreate extends TaskInput {
  projectId: string;
  columnId?: string;
}

export interface Comment {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface Board {
  project: Project;
  columns: BoardColumn[];
  tasks: Task[];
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

export interface Sandbox {
  id: string;
  createdAt: string;
  expiresAt: string;
}

export interface Session {
  token: string;
  user: Member;
  sandbox: Sandbox;
}

export interface Health {
  ok: boolean;
  storage: 'memory' | 'postgres';
  persistent: boolean;
  production: boolean;
  jwtConfigured: boolean;
}

export interface Dashboard {
  today: string;
  totals: { total: number; open: number; done: number; overdue: number };
  byStatus: Array<{ category: ColumnCategory; label: string; count: number }>;
  byAssignee: Array<{ memberId: string | null; name: string; open: number; done: number }>;
  overdue: Array<{
    id: string;
    title: string;
    projectId: string;
    projectName: string;
    assigneeId: string | null;
    dueDate: string;
    daysOverdue: number;
    priority: Priority;
  }>;
  workload: Array<{
    memberId: string;
    name: string;
    open: number;
    dueThisWeek: number;
    overdue: number;
    points: number;
  }>;
}

/** Error JSON returned by every API endpoint. */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: Array<{ path: string; message: string }> };
}

export function apiErrorOf(err: unknown): ApiErrorBody['error'] | null {
  const body = (err as { error?: unknown } | null)?.error as ApiErrorBody | undefined;
  return body && typeof body === 'object' && body.error && typeof body.error.message === 'string' ? body.error : null;
}
