export type Role = 'admin' | 'member';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type ColumnCategory = 'todo' | 'in_progress' | 'review' | 'done';

export const ROLES: readonly Role[] = ['admin', 'member'];
export const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high', 'urgent'];
export const COLUMN_CATEGORIES: readonly ColumnCategory[] = ['todo', 'in_progress', 'review', 'done'];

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
}

export interface Comment {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface SandboxInfo {
  id: string;
  createdAt: string;
  expiresAt: string;
}

export interface SeedData {
  members: Member[];
  projects: Project[];
  columns: BoardColumn[];
  tasks: Task[];
  comments: Comment[];
}

export interface TaskFilter {
  projectId?: string;
  columnId?: string;
  assigneeId?: string;
}

export type MemberPatch = Partial<Pick<Member, 'name' | 'email' | 'role' | 'title'>>;
export type ProjectPatch = Partial<Pick<Project, 'name' | 'description' | 'color'>>;
export type ColumnPatch = Partial<Pick<BoardColumn, 'name' | 'category' | 'position'>>;
export type TaskPatch = Partial<
  Pick<
    Task,
    | 'title'
    | 'description'
    | 'assigneeId'
    | 'priority'
    | 'labels'
    | 'startDate'
    | 'dueDate'
    | 'columnId'
    | 'position'
    | 'updatedAt'
  >
>;

export interface PositionUpdate {
  id: string;
  columnId: string;
  position: number;
}
