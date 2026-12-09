import type { BoardColumn, ColumnCategory, Member, Priority, Project, Task } from '../../core/models';

/** A task flattened with the names the table shows, sorts and filters on. */
export interface TaskRow {
  task: Task;
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  projectKey: string;
  status: string;
  category: ColumnCategory;
  statusOrder: number;
  assigneeId: string | null;
  assigneeName: string;
  priority: Priority;
  priorityRank: number;
  dueDate: string;
  labels: string;
}

export interface TaskTableFilter {
  text: string;
  projectId: string;
  assigneeId: string; // '' = any, 'none' = unassigned
  priority: string;
  category: string;
}

export const EMPTY_FILTER: TaskTableFilter = { text: '', projectId: '', assigneeId: '', priority: '', category: '' };

const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
const CATEGORY_ORDER: Record<ColumnCategory, number> = { todo: 0, in_progress: 1, review: 2, done: 3 };

export function toRows(tasks: Task[], projects: Project[], members: Member[], columns: BoardColumn[]): TaskRow[] {
  const p = new Map(projects.map((x) => [x.id, x]));
  const m = new Map(members.map((x) => [x.id, x]));
  const c = new Map(columns.map((x) => [x.id, x]));
  return tasks.map((task) => {
    const column = c.get(task.columnId);
    const category = column?.category ?? 'todo';
    return {
      task,
      id: task.id,
      title: task.title,
      projectId: task.projectId,
      projectName: p.get(task.projectId)?.name ?? '',
      projectKey: p.get(task.projectId)?.key ?? '',
      status: column?.name ?? '',
      category,
      statusOrder: CATEGORY_ORDER[category] * 100 + (column?.position ?? 0),
      assigneeId: task.assigneeId,
      assigneeName: (task.assigneeId && m.get(task.assigneeId)?.name) || 'Unassigned',
      priority: task.priority,
      priorityRank: PRIORITY_RANK[task.priority],
      dueDate: task.dueDate ?? '',
      labels: task.labels.join(' '),
    };
  });
}

/** MatTableDataSource.filterPredicate: the filter string is a serialised TaskTableFilter. */
export function rowMatches(row: TaskRow, serialized: string): boolean {
  const f: TaskTableFilter = { ...EMPTY_FILTER, ...(JSON.parse(serialized || '{}') as Partial<TaskTableFilter>) };
  if (f.projectId && row.projectId !== f.projectId) return false;
  if (f.assigneeId === 'none' ? row.assigneeId !== null : f.assigneeId && row.assigneeId !== f.assigneeId) return false;
  if (f.priority && row.priority !== f.priority) return false;
  if (f.category && row.category !== f.category) return false;
  const text = f.text.trim().toLowerCase();
  if (!text) return true;
  return [row.title, row.projectName, row.status, row.assigneeName, row.labels].some((v) =>
    v.toLowerCase().includes(text),
  );
}

/** MatTableDataSource.sortingDataAccessor: sort on ranks rather than display text. */
export function sortValue(row: TaskRow, column: string): string | number {
  switch (column) {
    case 'title':
      return row.title.toLowerCase();
    case 'project':
      return row.projectName.toLowerCase();
    case 'status':
      return row.statusOrder;
    case 'assignee':
      return row.assigneeId ? row.assigneeName.toLowerCase() : '￿';
    case 'priority':
      return row.priorityRank;
    case 'dueDate':
      return row.dueDate || '9999-12-31';
    default:
      return '';
  }
}
