import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService } from '../../services/auth.service';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let router: Router;
  let navigate: ReturnType<typeof vi.spyOn>;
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
    const fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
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

  it('shows "ya existe" when the backend answers 409', () => {
    authService.register.mockReturnValue(throwError(() => ({ status: 409 })));
    fillRegister();
    component.onRegister();
    expect(component.error()).toContain('ya existe');
    expect(component.loading()).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('when register succeeds but login fails, tells the user to log in', () => {
    authService.register.mockReturnValue(throwError(() => ({ etapa: 'login', cause: { status: 401 } })));
    fillRegister();
    component.onRegister();
    expect(component.success()).toBe('Registro exitoso. Inicia sesión');
    expect(component.error()).toBe('');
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
