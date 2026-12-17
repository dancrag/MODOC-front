import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { ApiError } from '../../models/api-error';

const apiError = (status: number, message: string, details: string[] = []): ApiError => ({
  timestamp: '2025-01-15T10:00:00Z', status, error: 'X', message, path: '/auth', details
});

describe('LoginComponent', () => {
  let component: LoginComponent;
  let router: Router;
  let navigate: ReturnType<typeof vi.spyOn>;
  let notifications: NotificationService;
  let fixture: ComponentFixture<LoginComponent>;
  const authService = { register: vi.fn(), login: vi.fn() };

  beforeEach(async () => {
    vi.useFakeTimers();
    localStorage.clear();
    authService.register.mockReset();
    authService.login.mockReset();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: authService }]
    }).compileComponents();
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    notifications = TestBed.inject(NotificationService);
    router = TestBed.inject(Router);
    navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    localStorage.clear();
  });

  function fillRegister(rol = 'COMPRADOR'): void {
    component.isLoginMode.set(false);
    component.registerForm.setValue({ usuario: 'nuevo', email: 'nuevo@modoc.com', password: 'secreto1', rol });
  }

  const user = (rol: string) => ({ id: 'nuevo', nombre: 'nuevo', email: 'nuevo@modoc.com', roles: [rol] });

  it('onRegister calls authService.register with the form values and does not store a token itself', () => {
    authService.register.mockReturnValue(of(user('COMPRADOR')));
    fillRegister();
    component.onRegister();
    expect(authService.register).toHaveBeenCalledWith('nuevo', 'nuevo@modoc.com', 'secreto1', 'COMPRADOR');
    expect(localStorage.getItem('auth_token')).toBeNull();
  });

  it('S21: 409 shows a toast titled "ya existe" with the backend message below', () => {
    authService.register.mockReturnValue(throwError(() => apiError(409, 'El usuario nuevo ya está registrado')));
    fillRegister();
    component.onRegister();
    expect(notifications.notificaciones()).toEqual([expect.objectContaining({
      tipo: 'error',
      titulo: 'El usuario ya existe. Elige otro nombre de usuario.',
      mensaje: 'El usuario nuevo ya está registrado',
      detalles: []
    })]);
    expect(component.loading()).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('S21: other register errors show "Error en el registro" with backend details', () => {
    authService.register.mockReturnValue(throwError(() => apiError(400, 'Datos inválidos', ['email: formato inválido'])));
    fillRegister();
    component.onRegister();
    expect(notifications.notificaciones()).toEqual([expect.objectContaining({
      tipo: 'error', titulo: 'Error en el registro', mensaje: 'Datos inválidos', detalles: ['email: formato inválido']
    })]);
  });

  it('S21: failed login shows a toast "Usuario o contraseña incorrectos" and no in-page error alert', () => {
    authService.login.mockReturnValue(throwError(() => apiError(401, 'Credenciales inválidas')));
    component.loginForm.setValue({ usuario: 'nuevo', password: 'mala' });
    component.onLogin();
    fixture.detectChanges();
    expect(notifications.notificaciones()).toEqual([expect.objectContaining({
      tipo: 'error', titulo: 'Usuario o contraseña incorrectos', mensaje: 'Credenciales inválidas'
    })]);
    expect(component.loading()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('.alert-error')).toBeNull();
  });

  it('when register succeeds but login fails, tells the user to log in', () => {
    authService.register.mockReturnValue(throwError(() => ({ etapa: 'login', cause: { status: 401 } })));
    fillRegister();
    component.onRegister();
    expect(component.success()).toBe('Registro exitoso. Inicia sesión');
    expect(notifications.notificaciones()).toEqual([]);
    expect(component.isLoginMode()).toBe(true);
    expect(component.loading()).toBe(false);
    expect(component.loginForm.value.usuario).toBe('nuevo');
    vi.advanceTimersByTime(1000);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('after register an AUTORIZADOR is redirected to /panel-autorizador', () => {
    authService.register.mockReturnValue(of(user('AUTORIZADOR')));
    fillRegister('AUTORIZADOR');
    component.onRegister();
    vi.advanceTimersByTime(1000);
    expect(navigate).toHaveBeenCalledWith(['/panel-autorizador']);
  });

  it('after register a COMPRADOR is redirected to /panel-comprador', () => {
    authService.register.mockReturnValue(of(user('COMPRADOR')));
    fillRegister('COMPRADOR');
    component.onRegister();
    vi.advanceTimersByTime(1000);
    expect(navigate).toHaveBeenCalledWith(['/panel-comprador']);
  });

  it('onLogin keeps redirecting an AUTORIZADOR to /panel-autorizador', () => {
    authService.login.mockReturnValue(of(user('AUTORIZADOR')));
    component.loginForm.setValue({ usuario: 'nuevo', password: 'secreto1' });
    component.onLogin();
    vi.advanceTimersByTime(1000);
    expect(authService.login).toHaveBeenCalledWith('nuevo', 'secreto1', '');
    expect(navigate).toHaveBeenCalledWith(['/panel-autorizador']);
  });
});
