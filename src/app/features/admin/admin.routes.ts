import { Routes } from '@angular/router';

/** Lazy feature: team management. Mounted behind roleGuard('admin') with canMatch. */
export default [
  {
    path: '',
    title: 'Team and roles · TaskFlow',
    loadComponent: () => import('./admin.page').then((m) => m.AdminPage),
  },
] satisfies Routes;
