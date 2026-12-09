import { Routes } from '@angular/router';

/** Lazy feature: team dashboard. */
export default [
  {
    path: '',
    title: 'Dashboard · TaskFlow',
    loadComponent: () => import('./dashboard.page').then((m) => m.DashboardPage),
  },
] satisfies Routes;
