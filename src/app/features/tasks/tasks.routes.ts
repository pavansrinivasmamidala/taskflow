import { Routes } from '@angular/router';

/** Lazy feature: the "All tasks" table (the task dialog lives here too and is lazy-imported). */
export default [
  {
    path: '',
    title: 'All tasks · TaskFlow',
    loadComponent: () => import('./all-tasks.page').then((m) => m.AllTasksPage),
  },
] satisfies Routes;
