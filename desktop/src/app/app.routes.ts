import type { Routes } from '@angular/router';
import { redirectIfAuthenticatedGuard, requireAdminGuard } from './core/auth.guard';
import { DjDetailPage } from './features/dj-detail/dj-detail.page';
import { DjsListPage } from './features/djs-list/djs-list.page';
import { LoginPage } from './features/login/login.page';

export const routes: Routes = [
  {
    path: 'login',
    component: LoginPage,
    canActivate: [redirectIfAuthenticatedGuard],
    title: 'Iniciar sesión — DJ Requests',
  },
  {
    path: 'djs',
    component: DjsListPage,
    canActivate: [requireAdminGuard],
    title: 'DJs — DJ Requests',
  },
  {
    path: 'djs/:id',
    component: DjDetailPage,
    canActivate: [requireAdminGuard],
    title: 'Detalle del DJ — DJ Requests',
  },
  { path: '', pathMatch: 'full', redirectTo: 'djs' },
  { path: '**', redirectTo: 'djs' },
];
