import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/auth/guards';

/**
 * Every feature area is lazy-loaded. The shell itself is lazy too, so the sign-in page ships
 * only what it needs. /admin uses canMatch, so members never even download its chunk.
 */
export const routes: Routes = [
  { path: 'login', canMatch: [guestGuard], loadChildren: () => import('./features/auth/auth.routes') },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'projects' },
      { path: 'projects', loadChildren: () => import('./features/boards/boards.routes') },
      { path: 'tasks', loadChildren: () => import('./features/tasks/tasks.routes') },
      { path: 'dashboard', loadChildren: () => import('./features/dashboard/dashboard.routes') },
      { path: 'admin', canMatch: [roleGuard('admin')], loadChildren: () => import('./features/admin/admin.routes') },
      {
        path: 'forbidden',
        title: 'Admins only · TaskFlow',
        loadComponent: () => import('./features/misc/status.page').then((m) => m.StatusPage),
        data: {
          code: '403',
          heading: 'Admins only',
          message: 'Team and role management is limited to admins. Sign in as the demo admin to try it.',
        },
      },
      {
        path: '**',
        title: 'Not found · TaskFlow',
        loadComponent: () => import('./features/misc/status.page').then((m) => m.StatusPage),
      },
    ],
  },
];
