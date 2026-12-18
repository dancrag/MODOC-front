import { Component, signal } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PanelLayoutComponent } from './panel-layout.component';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { Avatar, AVATAR_IMAGES } from '../../models';
import { ApiError } from '../../models/api-error';

@Component({
  standalone: true,
  imports: [PanelLayoutComponent],
  template: `
    <app-panel-layout titulo="Panel de Prueba" subtitulo="Subtítulo de prueba">
      <p class="contenido-proyectado">Contenido del panel</p>
    </app-panel-layout>
  `
})
class HostComponent {}

describe('PanelLayoutComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let el: HTMLElement;

  const authService = {
    currentUser: signal<any>(null),
    logout: vi.fn(),
    updateAvatar: vi.fn()
  };
  const router = { navigate: vi.fn() };
  const notifications = { success: vi.fn(), errorHttp: vi.fn() };

  async function setup(user: any = { id: 'c1', nombre: 'Ana', email: 'ana@modoc.com', roles: ['COMPRADOR'] }): Promise<void> {
    authService.currentUser.set(user);
    authService.logout.mockReset();
    authService.updateAvatar.mockReset();
    router.navigate.mockReset();
    notifications.success.mockReset();
    notifications.errorHttp.mockReset();
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
        { provide: NotificationService, useValue: notifications }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    el = fixture.nativeElement as HTMLElement;
    render();
  }

  function render(): void {
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  function click(target: Element | null): void {
    (target as HTMLElement).click();
    render();
  }

  const texto = (sel: string) => el.querySelector(sel)?.textContent?.trim();
  const avatarModal = () => el.querySelector('.modal.avatar-modal');

  it('muestra título y subtítulo y proyecta el contenido dentro de .main-content', async () => {
    await setup();
    expect(texto('.header .title-section h1')).toBe('Panel de Prueba');
    expect(texto('.header .subtitle')).toBe('Subtítulo de prueba');
    expect(el.querySelector('.panel-layout .main-content .contenido-proyectado')?.textContent).toBe('Contenido del panel');
  });

  it('el sidebar muestra nombre, email y rol; sin avatar muestra el placeholder', async () => {
    await setup();
    expect(texto('.sidebar-username')).toBe('Ana');
    expect(texto('.sidebar-userinfo p')).toBe('ana@modoc.com');
    expect(texto('.sidebar-role')).toBe('COMPRADOR');
    expect(texto('.avatar-placeholder-large')).toBe('👤');
    expect(el.querySelector('.avatar-img-large')).toBeNull();
  });

  it('con avatar muestra su imagen', async () => {
    await setup({ id: 'c1', nombre: 'Ana', email: 'ana@modoc.com', roles: ['COMPRADOR'], avatar: Avatar.ROBOT });
    expect(el.querySelector('.avatar-img-large')?.getAttribute('src')).toBe(AVATAR_IMAGES[Avatar.ROBOT]);
    expect(el.querySelector('.avatar-placeholder-large')).toBeNull();
  });

  it('el botón de menú abre el sidebar con overlay y el overlay lo cierra', async () => {
    await setup();
    expect(el.querySelector('.sidebar')?.classList.contains('open')).toBe(false);
    expect(el.querySelector('.sidebar-overlay')).toBeNull();
    click(el.querySelector('.menu-btn'));
    expect(el.querySelector('.sidebar')?.classList.contains('open')).toBe(true);
    click(el.querySelector('.sidebar-overlay'));
    expect(el.querySelector('.sidebar')?.classList.contains('open')).toBe(false);
    expect(el.querySelector('.sidebar-overlay')).toBeNull();
  });

  it('"Cerrar Sesión" hace logout y navega a /login', async () => {
    await setup();
    const boton = el.querySelector('.btn-logout-sidebar');
    expect(boton?.textContent?.trim()).toBe('🚪 Cerrar Sesión');
    click(boton);
    expect(authService.logout).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('elegir avatar lo guarda, muestra "✓ Avatar actualizado" y cierra el modal', async () => {
    await setup();
    authService.updateAvatar.mockReturnValue(of({}));
    click(el.querySelector('.avatar-btn-large'));
    expect(avatarModal()).toBeTruthy();
    expect(texto('.avatar-modal .modal-header h2')).toBe('Elegir Avatar');
    const opciones = el.querySelectorAll('.avatar-option');
    expect(opciones.length).toBe(Object.values(Avatar).length);
    click(opciones[0]);
    expect(authService.updateAvatar).toHaveBeenCalledWith(Object.values(Avatar)[0]);
    expect(notifications.success).toHaveBeenCalledWith('✓ Avatar actualizado');
    expect(avatarModal()).toBeNull();
  });

  it('error al guardar el avatar → toast "Error al actualizar el avatar" y el modal sigue abierto', async () => {
    await setup();
    const err: ApiError = {
      timestamp: '2026-01-01T00:00:00', status: 500, error: 'Internal Server Error',
      message: 'Error interno del servidor', path: '/auth/avatar', details: []
    };
    authService.updateAvatar.mockReturnValue(throwError(() => err));
    click(el.querySelector('.avatar-btn-large'));
    click(el.querySelectorAll('.avatar-option')[1]);
    expect(notifications.errorHttp).toHaveBeenCalledWith('Error al actualizar el avatar', err);
    expect(notifications.success).not.toHaveBeenCalled();
    expect(avatarModal()).toBeTruthy();
    expect(el.querySelector('.saving-text')).toBeNull();
    expect((el.querySelector('.avatar-option') as HTMLButtonElement).disabled).toBe(false);
  });

  it('el ✕ y el clic fuera cierran el modal de avatar sin guardar', async () => {
    await setup();
    click(el.querySelector('.avatar-btn-large'));
    click(el.querySelector('.btn-close-minimal'));
    expect(avatarModal()).toBeNull();
    click(el.querySelector('.avatar-btn-large'));
    click(el.querySelector('.modal-overlay'));
    expect(avatarModal()).toBeNull();
    expect(authService.updateAvatar).not.toHaveBeenCalled();
  });
});
