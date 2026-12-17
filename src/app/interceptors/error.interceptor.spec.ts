import { TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ErrorInterceptor } from './error.interceptor';
import { appConfig } from '../app.config';
import { ApiError } from '../models/api-error';

const URL = 'http://localhost:8080/api/ordenes';

function capturar(http: HttpClient): { err?: any } {
  const res: { err?: any } = {};
  http.get(URL).subscribe({ error: e => (res.err = e) });
  return res;
}

describe('ErrorInterceptor (S20)', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
        provideHttpClientTesting()
      ]
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => ctrl.verify());

  it('devuelve tal cual el cuerpo del backend cuando cumple el contrato', () => {
    const body: ApiError = {
      timestamp: '2025-01-15T10:00:00Z', status: 400, error: 'Bad Request',
      message: 'Datos inválidos', path: '/api/ordenes', details: ['proveedor: es obligatorio', 'fechaRequerida: inválida']
    };
    const res = capturar(http);
    ctrl.expectOne(URL).flush(body, { status: 400, statusText: 'Bad Request' });
    expect(res.err).toEqual(body);
  });

  it('error de red (status 0) → "No se pudo conectar con el servidor"', () => {
    const res = capturar(http);
    ctrl.expectOne(URL).error(new ProgressEvent('error'));
    expect(res.err).toEqual({
      timestamp: expect.any(String), status: 0, error: 'Error de conexión',
      message: 'No se pudo conectar con el servidor', path: '/api/ordenes', details: []
    });
  });

  it('500 con cuerpo no JSON → mensaje propio por status y details vacío', () => {
    const res = capturar(http);
    ctrl.expectOne(URL).flush('<html>boom</html>', { status: 500, statusText: 'Internal Server Error' });
    expect(res.err).toEqual({
      timestamp: expect.any(String), status: 500, error: 'Internal Server Error',
      message: 'Error interno del servidor', path: '/api/ordenes', details: []
    });
  });

  it('cuerpo JSON incompleto → completa campos faltantes desde el status', () => {
    const res = capturar(http);
    ctrl.expectOne(URL).flush({ message: 'Orden no encontrada' }, { status: 404, statusText: 'Not Found' });
    expect(res.err).toEqual({
      timestamp: expect.any(String), status: 404, error: 'Not Found',
      message: 'Orden no encontrada', path: '/api/ordenes', details: []
    });
  });

  it('cuerpo vacío 403 → mensaje por status', () => {
    const res = capturar(http);
    ctrl.expectOne(URL).flush(null, { status: 403, statusText: 'Forbidden' });
    expect(res.err.status).toBe(403);
    expect(res.err.message).toBe('No tienes permiso para realizar esta acción');
    expect(res.err.details).toEqual([]);
  });

  it('PRESERVE: las respuestas exitosas pasan sin cambios', () => {
    let data: any;
    http.get(URL).subscribe(d => (data = d));
    ctrl.expectOne(URL).flush([{ id: 1 }]);
    expect(data).toEqual([{ id: 1 }]);
  });
});

describe('appConfig registra el ErrorInterceptor global', () => {
  it('normaliza errores con la configuración real de la app', () => {
    TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
    const http = TestBed.inject(HttpClient);
    const ctrl = TestBed.inject(HttpTestingController);
    const res = capturar(http);
    ctrl.expectOne(URL).error(new ProgressEvent('error'));
    expect(res.err.message).toBe('No se pudo conectar con el servidor');
    expect(res.err.status).toBe(0);
  });
});
