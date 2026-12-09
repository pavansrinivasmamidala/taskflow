import { Routes } from '@angular/router';

/** Lazy feature: workspace projects and Kanban boards. */
export default [
  {
    path: '',
    title: 'Projects · TaskFlow',
    loadComponent: () => import('./projects.page').then((m) => m.ProjectsPage),
  },
  {
    path: ':projectId',
    title: 'Board · TaskFlow',
    loadComponent: () => import('./board.page').then((m) => m.BoardPage),
  },
] satisfies Routes;
