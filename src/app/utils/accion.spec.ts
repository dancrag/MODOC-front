import { EnvironmentInjector, WritableSignal, createEnvironmentInjector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { NotificationService } from '../services/notification.service';
import { ApiError } from '../models/api-error';
import { EjecutarAccion, crearAccion } from './accion';

describe('crearAccion (S6)', () => {
  let injector: EnvironmentInjector;
  let loading: WritableSignal<boolean>;
  let success: WritableSignal<string>;
  let recargar: ReturnType<typeof vi.fn<() => void>>;
  let notifications: NotificationService;

  beforeEach(() => {
    vi.useFakeTimers();
    injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    notifications = TestBed.inject(NotificationService);
    loading = signal(false);
    success = signal('mensaje previo');
    recargar = vi.fn<() => void>();
  });
  afterEach(() => {
    if (!injector.destroyed) injector.destroy();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  const crear = (): EjecutarAccion =>
    runInInjectionContext(injector, () => crearAccion({ loading, success, recargar }));

  it('exige un contexto de inyección', () => {
    expect(() => crearAccion({ loading, success, recargar })).toThrow();
  });

  it('al iniciar: loading=true y borra el mensaje de éxito mientras espera la respuesta', () => {
    const respuesta = new Subject<string>();
    crear()(respuesta, { exito: () => 'ok', error: 'Error X' });
    expect(loading()).toBe(true);
    expect(success()).toBe('');
    expect(recargar).not.toHaveBeenCalled();
  });

  it('éxito: mensaje con la respuesta, alExito, loading=false y recarga a los 1000 ms (no antes)', () => {
    const pasos: string[] = [];
    crear()(of('OC-1'), {
      exito: (folio) => `✓ Orden ${folio} lista.`,
      error: 'Error X',
      alExito: (folio) => pasos.push(`alExito ${folio} loading=${loading()}`)
    });
    expect(success()).toBe('✓ Orden OC-1 lista.');
    expect(pasos).toEqual(['alExito OC-1 loading=true']);
    expect(loading()).toBe(false);
    vi.advanceTimersByTime(999);
    expect(recargar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(notifications.notificaciones()).toEqual([]);
  });

  it('recargaInmediata: recarga en el acto, sin temporizador', () => {
    crear()(of(null), { exito: () => 'ok', error: 'Error X', recargaInmediata: true });
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('destruir el contexto cancela la recarga diferida pendiente', () => {
    crear()(of(null), { exito: () => 'ok', error: 'Error X' });
    expect(vi.getTimerCount()).toBe(1);
    injector.destroy();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(recargar).not.toHaveBeenCalled();
  });

  it('error: loading=false, toast errorHttp con el título y message/details; sin éxito ni recarga', () => {
    const apiError: ApiError = {
      timestamp: '2025-01-15T10:00:00Z', status: 409, error: 'Conflict', message: 'Transición inválida', path: '/x', details: ['d1']
    };
    const alExito = vi.fn();
    crear()(throwError(() => apiError), { exito: () => 'ok', error: 'Error al aprobar la orden', alExito });
    expect(loading()).toBe(false);
    expect(success()).toBe('');
    expect(alExito).not.toHaveBeenCalled();
    expect(notifications.notificaciones()).toEqual([expect.objectContaining({
      tipo: 'error', titulo: 'Error al aprobar la orden', mensaje: 'Transición inválida', detalles: ['d1']
    })]);
    vi.advanceTimersByTime(5000);
    expect(recargar).not.toHaveBeenCalled();
  });
});
