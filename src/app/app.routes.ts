import { Routes } from '@angular/router';
import { AuthGuard, RoleGuard } from './guards';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./components/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'unauthorized',
    loadComponent: () => import('./components/unauthorized/unauthorized.component').then(m => m.UnauthorizedComponent)
  },
  {
    path: 'panel-comprador',
    canActivate: [AuthGuard, RoleGuard],
    data: { role: 'COMPRADOR' },
    loadComponent: () => import('./components/panel-comprador/panel-comprador.component').then(m => m.PanelCompradorComponent)
  },
  {
    path: 'panel-autorizador',
    canActivate: [AuthGuard, RoleGuard],
    data: { role: 'AUTORIZADOR' },
    loadComponent: () => import('./components/panel-autorizador/panel-autorizador.component').then(m => m.PanelAutorizadorComponent)
  },
  {
    path: '',
    redirectTo: '/login',
    pathMatch: 'full'
  }
];
