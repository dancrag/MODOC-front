import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('register persists the user in the backend and then logs in with a real token', () => {
    let nombre = '';
    service.register('nuevo', 'nuevo@modoc.com', 'secreto1', 'COMPRADOR').subscribe(user => {
      nombre = user.nombre;
    });

    const registro = http.expectOne('http://localhost:8080/auth/register');
    expect(registro.request.method).toBe('POST');
    expect(registro.request.body).toEqual({
      usuario: 'nuevo',
      email: 'nuevo@modoc.com',
      password: 'secreto1',
      rol: 'COMPRADOR'
    });
    registro.flush({ id: 3, usuario: 'nuevo' }, { status: 201, statusText: 'Created' });

    const login = http.expectOne('http://localhost:8080/auth/login');
    expect(login.request.body).toEqual({ usuario: 'nuevo', password: 'secreto1' });
    login.flush({ token: 'jwt-real', usuario: 'nuevo', email: 'nuevo@modoc.com', rol: 'COMPRADOR' });

    expect(nombre).toBe('nuevo');
    expect(localStorage.getItem('auth_token')).toBe('jwt-real');
  });

  it('register does not log in nor store a token when the backend rejects it', () => {
    let failed = false;
    service.register('existente', 'e@modoc.com', 'secreto1', 'COMPRADOR').subscribe({
      error: () => (failed = true)
    });

    http.expectOne('http://localhost:8080/auth/register')
      .flush(null, { status: 409, statusText: 'Conflict' });
    http.expectNone('http://localhost:8080/auth/login');

    expect(failed).toBe(true);
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(service.getCurrentUser()).toBeNull();
  });

  it('register marks the error with etapa "login" when the user was created but login failed', () => {
    let error: any = null;
    service.register('nuevo', 'nuevo@modoc.com', 'secreto1', 'COMPRADOR').subscribe({
      error: (e) => (error = e)
    });

    http.expectOne('http://localhost:8080/auth/register')
      .flush({ id: 3, usuario: 'nuevo' }, { status: 201, statusText: 'Created' });
    http.expectOne('http://localhost:8080/auth/login')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(error?.etapa).toBe('login');
    expect(error?.cause?.status).toBe(401);
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(service.getCurrentUser()).toBeNull();
  });

  it('login keeps its previous behavior: stores token and user from the backend', () => {
    service.login('danielcruz', 'password123', '').subscribe();
    http.expectOne('http://localhost:8080/auth/login')
      .flush({ token: 't', usuario: 'danielcruz', email: 'd@x.com', rol: 'COMPRADOR' });
    expect(localStorage.getItem('auth_token')).toBe('t');
    expect(service.getCurrentUser()?.roles).toEqual(['COMPRADOR']);
  });

  it('Signals: currentUser refleja login y logout, y hasRole lo sigue', () => {
    expect(service.currentUser()).toBeNull();
    service.login('danielcruz', 'password123', '').subscribe();
    http.expectOne('http://localhost:8080/auth/login')
      .flush({ token: 't', usuario: 'danielcruz', email: 'd@x.com', rol: 'AUTORIZADOR' });
    expect(service.currentUser()?.nombre).toBe('danielcruz');
    expect(service.hasRole('AUTORIZADOR')).toBe(true);

    service.logout();
    expect(service.currentUser()).toBeNull();
    expect(service.hasRole('AUTORIZADOR')).toBe(false);
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('auth_user')).toBeNull();
  });

  it('Signals: currentUser se restaura desde localStorage al crear el servicio', () => {
    localStorage.setItem('auth_token', 't');
    localStorage.setItem('auth_user', JSON.stringify({ id: 'x', nombre: 'Guardado', email: 'g@x.com', roles: ['COMPRADOR'] }));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    expect(service.currentUser()?.nombre).toBe('Guardado');
    expect(service.getCurrentUser()?.nombre).toBe('Guardado');
  });
});
