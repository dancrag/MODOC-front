import { TestBed } from '@angular/core/testing';
import { NotificationService } from './notification.service';

describe('NotificationService (S21)', () => {
  let service: NotificationService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(NotificationService);
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('agrega notificaciones con id único, tipo, título, mensaje y detalles', () => {
    const a = service.error('Error al crear la orden', { mensaje: 'Datos inválidos', detalles: ['proveedor: es obligatorio'] });
    const b = service.success('Listo');
    const c = service.info('Aviso');
    expect(new Set([a, b, c]).size).toBe(3);
    expect(service.notificaciones()).toEqual([
      { id: a, tipo: 'error', titulo: 'Error al crear la orden', mensaje: 'Datos inválidos', detalles: ['proveedor: es obligatorio'] },
      { id: b, tipo: 'success', titulo: 'Listo', mensaje: undefined, detalles: [] },
      { id: c, tipo: 'info', titulo: 'Aviso', mensaje: undefined, detalles: [] }
    ]);
  });

  it('errorHttp usa message y details del ApiError bajo el título de la acción', () => {
    service.errorHttp('Error al aprobar la orden', {
      timestamp: 't', status: 409, error: 'Conflict', message: 'La orden no está ENVIADA', path: '/x', details: ['estatus: BORRADOR']
    });
    const [n] = service.notificaciones();
    expect(n.tipo).toBe('error');
    expect(n.titulo).toBe('Error al aprobar la orden');
    expect(n.mensaje).toBe('La orden no está ENVIADA');
    expect(n.detalles).toEqual(['estatus: BORRADOR']);
  });

  it('errorHttp con un error que no es ApiError muestra solo el título', () => {
    service.errorHttp('Error al cargar las órdenes', new Error('x'));
    const [n] = service.notificaciones();
    expect(n.titulo).toBe('Error al cargar las órdenes');
    expect(n.mensaje).toBeUndefined();
    expect(n.detalles).toEqual([]);
  });

  it('dismiss elimina solo la notificación indicada', () => {
    const a = service.error('A');
    const b = service.error('B');
    service.dismiss(a);
    expect(service.notificaciones().map(n => n.id)).toEqual([b]);
    service.dismiss(999);
    expect(service.notificaciones().map(n => n.id)).toEqual([b]);
  });

  it('se descarta automáticamente a los ~6 s y limpia su temporizador', () => {
    service.error('A');
    vi.advanceTimersByTime(5999);
    expect(service.notificaciones().length).toBe(1);
    vi.advanceTimersByTime(1);
    expect(service.notificaciones().length).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('dismiss manual cancela el temporizador pendiente', () => {
    const a = service.error('A');
    expect(vi.getTimerCount()).toBe(1);
    service.dismiss(a);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('al destruirse el injector se cancelan los temporizadores', () => {
    service.error('A');
    service.info('B');
    expect(vi.getTimerCount()).toBe(2);
    TestBed.resetTestingModule();
    expect(vi.getTimerCount()).toBe(0);
  });
});
