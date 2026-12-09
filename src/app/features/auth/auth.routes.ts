import { Routes } from '@angular/router';

/** Lazy feature: demo sign-in. */
export default [
  { path: '', title: 'Sign in · TaskFlow', loadComponent: () => import('./login.page').then((m) => m.LoginPage) },
] satisfies Routes;
