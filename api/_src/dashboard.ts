import type { BoardColumn, ColumnCategory, Member, Priority, Project, Task } from './types';
import { addDays } from './seed';

export interface StatusCount {
  category: ColumnCategory;
  label: string;
  count: number;
}

export interface AssigneeCount {
  memberId: string | null;
  name: string;
  open: number;
  done: number;
}

export interface WorkloadRow {
  memberId: string;
  name: string;
  open: number;
  dueThisWeek: number;
  overdue: number;
  /** Open tasks weighted by priority (low 1, medium 2, high 3, urgent 5). */
  points: number;
}

export interface OverdueTask {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  assigneeId: string | null;
  dueDate: string;
  daysOverdue: number;
  priority: Priority;
}

export interface Dashboard {
  today: string;
  totals: { total: number; open: number; done: number; overdue: number };
  byStatus: StatusCount[];
  byAssignee: AssigneeCount[];
  overdue: OverdueTask[];
  workload: WorkloadRow[];
}

const STATUS_LABELS: Record<ColumnCategory, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  review: 'Review',
  done: 'Done',
};

const WEIGHT: Record<Priority, number> = { low: 1, medium: 2, high: 3, urgent: 5 };

const dayDiff = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function buildDashboard(
  today: string,
  tasks: Task[],
  columns: BoardColumn[],
  members: Member[],
  projects: Project[],
): Dashboard {
  const categoryOf = new Map(columns.map((c) => [c.id, c.category]));
  const projectName = new Map(projects.map((p) => [p.id, p.name]));
  const weekEnd = addDays(today, 7);
  const isDone = (t: Task) => categoryOf.get(t.columnId) === 'done';
  const isOverdue = (t: Task) => !isDone(t) && !!t.dueDate && t.dueDate < today;

  const byStatus: StatusCount[] = (Object.keys(STATUS_LABELS) as ColumnCategory[]).map((category) => ({
    category,
    label: STATUS_LABELS[category],
    count: tasks.filter((t) => categoryOf.get(t.columnId) === category).length,
  }));

  const byAssignee: AssigneeCount[] = members.map((m) => {
    const mine = tasks.filter((t) => t.assigneeId === m.id);
    return {
      memberId: m.id,
      name: m.name,
      open: mine.filter((t) => !isDone(t)).length,
      done: mine.filter(isDone).length,
    };
  });
  const unassigned = tasks.filter((t) => !t.assigneeId);
  if (unassigned.length) {
    byAssignee.push({
      memberId: null,
      name: 'Unassigned',
      open: unassigned.filter((t) => !isDone(t)).length,
      done: unassigned.filter(isDone).length,
    });
  }

  const overdue: OverdueTask[] = tasks
    .filter(isOverdue)
    .map((t) => ({
      id: t.id,
      title: t.title,
      projectId: t.projectId,
      projectName: projectName.get(t.projectId) ?? '',
      assigneeId: t.assigneeId,
      dueDate: t.dueDate!,
      daysOverdue: dayDiff(t.dueDate!, today),
      priority: t.priority,
    }))
    .sort((a, b) => b.daysOverdue - a.daysOverdue || a.title.localeCompare(b.title));

  const workload: WorkloadRow[] = members
    .map((m) => {
      const open = tasks.filter((t) => t.assigneeId === m.id && !isDone(t));
      return {
        memberId: m.id,
        name: m.name,
        open: open.length,
        dueThisWeek: open.filter((t) => !!t.dueDate && t.dueDate >= today && t.dueDate <= weekEnd).length,
        overdue: open.filter(isOverdue).length,
        points: open.reduce((sum, t) => sum + WEIGHT[t.priority], 0),
      };
    })
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));

  const done = tasks.filter(isDone).length;
  return {
    today,
    totals: { total: tasks.length, open: tasks.length - done, done, overdue: overdue.length },
    byStatus,
    byAssignee,
    overdue,
    workload,
  };
}
